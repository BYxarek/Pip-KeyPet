
package com.keypet.pip

import android.app.Notification
import android.app.PendingIntent
import android.content.ComponentName
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.time.Instant
import java.time.ZoneId
import kotlin.math.roundToInt

internal fun textFields(header: ByteArray, limit: Int, vararg fields: Pair<String, Int>): ByteArray {
    val result = java.io.ByteArrayOutputStream(limit)
    result.write(header)
    fields.forEachIndexed { index, (text, max) ->
        val available = minOf(max, limit - result.size() - (fields.size - index)).coerceAtLeast(0)
        var used = 0
        var position = 0
        while (position < text.length) {
            val point = text.codePointAt(position)
            position += Character.charCount(point)
            if (point == 0) continue
            val bytes = String(Character.toChars(point)).encodeToByteArray()
            if (used + bytes.size > available) break
            result.write(bytes)
            used += bytes.size
        }
        result.write(0)
    }
    return result.toByteArray()
}

class PhoneCompanion : NotificationListenerService() {
    companion object {
        internal var listener: PhoneCompanion? = null
            private set
        private val filtered = setOf(
            Notification.CATEGORY_TRANSPORT, Notification.CATEGORY_SERVICE, Notification.CATEGORY_PROGRESS,
            Notification.CATEGORY_SYSTEM, Notification.CATEGORY_STATUS, Notification.CATEGORY_ERROR,
        )
        private val sensitive = Regex(
            """(?iu)(?:\botp\b|\b2fa\b|\bpin\b|\bpasscode\b|парол|код[а-я]*\s*(?:вход|подтвержд|безопасн)|verification code|security code|one.time|банк|сбер|тинькофф|t.?bank|banking|bank\b|\b\d{4,8}\b)"""
        )
    }

    private val posted = mutableMapOf<String, Int>()
    private var nextId = 1
    private var incoming: Pair<Int, StatusBarNotification>? = null
    private var player: MediaController? = null
    private val sessions by lazy { getSystemService(MediaSessionManager::class.java) }
    private val audio by lazy { getSystemService(AudioManager::class.java) }
    private val component by lazy { ComponentName(this, PhoneCompanion::class.java) }
    private val handler = Handler(Looper.getMainLooper())
    private val mediaChanges = MediaSessionManager.OnActiveSessionsChangedListener { selectPlayer(it.orEmpty()) }
    private val mediaCallback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) = sendTrack()
        override fun onPlaybackStateChanged(state: PlaybackState?) = sendTrack()
        override fun onSessionDestroyed() = updatePlayer()
    }
    private val refresh = object : Runnable {
        override fun run() {
            if (listener !== this@PhoneCompanion) return
            if (PipService.state.value.phoneReady) {
                updatePlayer()
                sendVolume()
            }
            handler.postDelayed(this, 5_000)
        }
    }

    override fun onListenerConnected() {
        listener = this
        super.onListenerConnected()
        runCatching { sessions.addOnActiveSessionsChangedListener(mediaChanges, component, handler) }
        handler.removeCallbacks(refresh)
        handler.post(refresh)
        sync()
    }

    override fun onListenerDisconnected() {
        if (listener === this) {
            handler.removeCallbacks(refresh)
            sessions.removeOnActiveSessionsChangedListener(mediaChanges)
            player?.unregisterCallback(mediaCallback)
            player = null
            val link = PipService.active
            for (id in posted.values) link?.relay { packet(3, id) }
            link?.relay { packet(4) }
            link?.relay { packet(6) }
            resetLink()
            listener = null
        }
        super.onListenerDisconnected()
    }

    internal fun resetLink() {
        posted.clear()
        incoming = null
    }

    internal fun sync() {
        if (!PipService.state.value.phoneReady) return
        runCatching { activeNotifications.orEmpty() }.getOrDefault(emptyArray())
            .sortedByDescending { it.postTime }.take(8).asReversed().forEach { forward(it, quiet = true) }
        updatePlayer()
        sendVolume()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) = forward(sbn, quiet = false)

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        posted.remove(sbn.key)?.let { uid -> PipService.active?.relay { packet(3, uid) } }
        if (incoming?.second?.key == sbn.key) {
            incoming = null
            PipService.active?.relay { packet(6) }
        }
    }

    @Suppress("DEPRECATION")
    private fun forward(sbn: StatusBarNotification, quiet: Boolean) {
        if (sbn.packageName == packageName || !PipService.state.value.phoneReady) return
        val notification = sbn.notification
        if (notification.visibility == Notification.VISIBILITY_SECRET ||
            notification.flags and Notification.FLAG_LOCAL_ONLY != 0) return
        val service = PipService.active ?: return
        if (notification.category == Notification.CATEGORY_CALL) {
            val extras = notification.extras
            if (extras.getInt(Notification.EXTRA_CALL_TYPE) == Notification.CallStyle.CALL_TYPE_INCOMING
                && pending(extras, Notification.EXTRA_ANSWER_INTENT) != null
                && pending(extras, Notification.EXTRA_DECLINE_INTENT) != null) {
                val id = incoming?.takeIf { it.second.key == sbn.key }?.first ?: nextId++
                incoming = id to sbn
                val name = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: "Входящий звонок"
                service.relay { limit -> textFields(packet(5, id), limit, name to 64) }
            } else if (incoming?.second?.key == sbn.key) {
                incoming = null
                service.relay { packet(6) }
            }
            return
        }
        if (!sbn.isClearable || notification.category in filtered ||
            notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        val label = runCatching {
            packageManager.getApplicationInfo(sbn.packageName, 0)
                .loadLabel(packageManager).toString()
        }.getOrDefault(sbn.packageName.substringAfterLast('.'))
        val relevant = notification.publicVersion ?: notification
        val title = relevant.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val body = (relevant.extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: relevant.extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        val original = notification.extras
        val containsSensitive = sensitive.containsMatchIn(
            listOf(sbn.packageName, label, title, body, original.getCharSequence(Notification.EXTRA_TITLE),
                original.getCharSequence(Notification.EXTRA_TEXT), original.getCharSequence(Notification.EXTRA_BIG_TEXT))
                .joinToString(" ")
        )
        if (containsSensitive || (title.isBlank() && body.isBlank())) return
        val id = posted[sbn.key] ?: nextId++.also {
            if (posted.size >= 64) posted.remove(posted.keys.first())
            posted[sbn.key] = it
        }
        val time = Instant.ofEpochMilli(sbn.postTime).atZone(ZoneId.systemDefault())
        val header = packet(2, id) + byteArrayOf(time.hour.toByte(), time.minute.toByte(), if (quiet) 1 else 0)
        service.relay { limit -> textFields(header, limit, label to 23, title to 45, body to 103) }
    }

    @Suppress("DEPRECATION")
    private fun pending(extras: Bundle, key: String): PendingIntent? =
        if (Build.VERSION.SDK_INT >= 33) extras.getParcelable(key, PendingIntent::class.java)
        else extras.getParcelable(key) as? PendingIntent

    private fun updatePlayer() = selectPlayer(runCatching { sessions.getActiveSessions(component) }.getOrDefault(emptyList()))

    private fun selectPlayer(active: List<MediaController>) {
        val next = active.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: active.firstOrNull()
        if (player?.sessionToken != next?.sessionToken) {
            player?.unregisterCallback(mediaCallback)
            player = next
            player?.registerCallback(mediaCallback, handler)
        }
        sendTrack()
    }

    private fun sendTrack() {
        val controller = player
        val metadata = controller?.metadata
        val title = metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        val service = PipService.active ?: return
        if (title.isBlank()) {
            service.relay { packet(4) }
            return
        }
        val artist = metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty()
        val duration = (metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L).coerceIn(0, 86_400_000)
        val state = controller?.playbackState
        val position = (state?.position ?: 0L).coerceIn(0, 86_400_000)
        val header = packet(4, (duration / 1000).toInt(), (position / 1000).toInt()) +
            byteArrayOf(if (state?.state == PlaybackState.STATE_PLAYING) 1 else 0)
        service.relay { limit -> textFields(header, limit, title to 65, artist to 48) }
    }

    private fun sendVolume() {
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val volume = (audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max).roundToInt()
        PipService.active?.relay { byteArrayOf(8, volume.toByte()) }
    }

    internal fun command(command: Int, uid: Int) {
        when (command) {
            0 -> posted.entries.firstOrNull { it.value == uid }?.let { cancelNotification(it.key) }
            1, 2 -> incoming?.takeIf { it.first == uid }?.second?.let {
                val extra = if (command == 1) Notification.EXTRA_ANSWER_INTENT else Notification.EXTRA_DECLINE_INTENT
                val action = pending(it.notification.extras, extra)
                if (action?.creatorPackage == it.packageName) runCatching { action.send() }
            }
            3 -> player?.let {
                val controls = it.transportControls
                if (it.playbackState?.state == PlaybackState.STATE_PLAYING) controls.pause() else controls.play()
            }
            4 -> player?.transportControls?.skipToNext()
            5 -> player?.transportControls?.skipToPrevious()
            6, 7 -> {
                audio.adjustStreamVolume(AudioManager.STREAM_MUSIC,
                    if (command == 6) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, 0)
                sendVolume()
            }
        }
    }
}
