package com.keypet.pip

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentValues
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaRecorder
import android.net.Uri
import android.os.IBinder
import android.os.SystemClock
import android.provider.MediaStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

internal class PipRecorder : Service() {
    companion object {
        private const val CHANNEL = "pip_recording"
        private const val ID = 13
        private const val DISARM = "com.keypet.pip.DISARM_RECORDER"
        private const val UNAVAILABLE = 0
        private const val READY = 1
        private const val RECORDING = 2
        private const val FAILED = 3
        private val mutable = MutableStateFlow(UNAVAILABLE)
        val status = mutable.asStateFlow()
        var active: PipRecorder? = null
            private set
    }

    private var recorder: MediaRecorder? = null
    private var output: Uri? = null
    private var started = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == DISARM) {
            stopSelf()
            return START_NOT_STICKY
        }
        try {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, "Диктофон Пипа", NotificationManager.IMPORTANCE_LOW)
            )
            startForeground(ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
            if (PipService.state.value.phoneReady) {
                active = this
                publish(if (recorder == null) READY else RECORDING)
            } else stopSelf()
        } catch (_: SecurityException) {
            PipService.active?.report("Откройте приложение и разрешите доступ к микрофону")
            stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun notification(): Notification {
        val stop = PendingIntent.getService(this, 0,
            Intent(this, PipRecorder::class.java).setAction(DISARM), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 0,
            Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_pip_notification)
            .setContentTitle("Диктофон Пипа")
            .setContentText(if (recorder == null) "Ожидает команду с брелока" else "Идёт запись звука")
            .setContentIntent(open).setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Выключить", stop).build()).build()
    }

    private fun publish(state: Int) {
        mutable.value = state
        val seconds = if (state == RECORDING) ((SystemClock.elapsedRealtime() - started) / 1000).toInt() else 0
        PipService.active?.relay { packet(10, seconds) + byteArrayOf(state.toByte()) }
        if (state != UNAVAILABLE) getSystemService(NotificationManager::class.java).notify(ID, notification())
    }

    fun command(action: Int) {
        if (active !== this) return
        when (action) {
            0 -> publish(mutable.value)
            1 -> if (recorder == null) startRecording() else publish(RECORDING)
            2 -> publish(if (finishRecording()) READY else FAILED)
        }
    }

    private fun startRecording() {
        try {
            val values = ContentValues().apply {
                put(MediaStore.Audio.Media.DISPLAY_NAME, "Pip-" + System.currentTimeMillis() + ".m4a")
                put(MediaStore.Audio.Media.MIME_TYPE, "audio/mp4")
                put(MediaStore.Audio.Media.RELATIVE_PATH, "Music/Pip")
                put(MediaStore.Audio.Media.IS_PENDING, 1)
            }
            val uri = checkNotNull(contentResolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, values))
            output = uri
            val media = MediaRecorder(this)
            recorder = media
            media.setOnErrorListener { failed, _, _ ->
                if (recorder === failed) {
                    finishRecording(keep = false)
                    publish(FAILED)
                }
            }
            media.setAudioSource(MediaRecorder.AudioSource.MIC)
            media.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            media.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            checkNotNull(contentResolver.openFileDescriptor(uri, "w")).use { file ->
                media.setOutputFile(file.fileDescriptor)
                media.prepare()
                media.start()
            }
            started = SystemClock.elapsedRealtime()
            publish(RECORDING)
        } catch (_: Exception) {
            finishRecording(keep = false)
            publish(FAILED)
        }
    }

    private fun finishRecording(keep: Boolean = true): Boolean {
        val media = recorder
        recorder = null
        val saved = keep && media != null && runCatching { media.stop() }.isSuccess
        media?.release()
        val uri = output ?: return media == null
        output = null
        return runCatching {
            if (saved) {
                val values = ContentValues().apply { put(MediaStore.Audio.Media.IS_PENDING, 0) }
                if (contentResolver.update(uri, values, null, null) == 1) return true
            }
            contentResolver.delete(uri, null, null)
            false
        }.getOrDefault(false)
    }

    override fun onDestroy() {
        finishRecording()
        if (active === this) {
            active = null
            publish(UNAVAILABLE)
        }
        super.onDestroy()
    }
}
