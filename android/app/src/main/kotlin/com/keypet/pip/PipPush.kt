
package com.keypet.pip

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.net.URI
import java.util.concurrent.TimeUnit
import javax.net.ssl.HttpsURLConnection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

class PipApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(PipPush.channel, "Уведомления Пипа", NotificationManager.IMPORTANCE_DEFAULT)
        )
        PipPush.restore(this)
    }
}

@Suppress("DEPRECATION")
internal object PipPush {
    const val channel = "pip_alerts"
    private val lock = Any()
    private fun prefs(context: Context) = context.getSharedPreferences("pip_push", Context.MODE_PRIVATE)

    fun address(context: Context): String = prefs(context).getString("server", "").orEmpty()
    fun enabled(context: Context): Boolean = prefs(context).contains("registration")

    fun restore(context: Context) {
        prefs(context).getString("firebase", null)?.let {
            runCatching { initialize(context, JSONObject(it)) }
        }
    }

    private fun initialize(context: Context, values: JSONObject) {
        val existing = FirebaseApp.getApps(context).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }
        if (existing != null) {
            check(existing.options.applicationId == values.getString("appId")) { "Сначала отключите прежний шлюз" }
            return
        }
        val options = FirebaseOptions.Builder()
            .setApplicationId(values.getString("appId"))
            .setProjectId(values.getString("projectId"))
            .setApiKey(values.getString("apiKey"))
            .setGcmSenderId(values.getString("senderId"))
            .build()
        FirebaseApp.initializeApp(context, options)
    }

    fun normalize(input: String): String {
        val parsed = URI(input.trim())
        require(parsed.scheme == "https" && parsed.host != null && parsed.userInfo == null &&
            parsed.query == null && parsed.fragment == null && parsed.normalize() == parsed) {
            "Введите HTTPS-адрес панели без ключа и параметров"
        }
        return parsed.toString().trimEnd('/')
    }

    suspend fun enable(context: Context, url: String, key: String) = withContext(Dispatchers.IO) {
        synchronized(lock) {
            val server = normalize(url)
            val access = key.trim()
            require(access.length >= 24) { "Ключ USB-шлюза слишком короткий" }
            val saved = prefs(context)
            check(!enabled(context) || address(context) == server) { "Сначала отключите прежний шлюз" }
            val config = request(server, access, "config").optJSONObject("firebase")
                ?: error("На шлюзе не настроен FCM")
            initialize(context, config)
            val messaging = FirebaseMessaging.getInstance()
            val previous = saved.getString("registration", null)
            val registration = try {
                Tasks.await(messaging.token, 20, TimeUnit.SECONDS).also { subscribe(server, access, it) }
            } catch (error: Exception) {
                if (previous == null) FirebaseApp.getInstance().delete()
                throw error
            }
            if (previous != null && previous != registration) runCatching { unsubscribe(server, access, previous) }
            saved.edit().putString("server", server).putString("access", access).putString("firebase", config.toString())
                .putString("registration", registration).apply()
            messaging.isAutoInitEnabled = true
        }
    }

    suspend fun test(context: Context) = withContext(Dispatchers.IO) {
        synchronized(lock) {
            val saved = prefs(context)
            request(address(context), saved.getString("access", "").orEmpty(), "test", JSONObject())
        }
    }

    suspend fun disable(context: Context) = withContext(Dispatchers.IO) {
        synchronized(lock) {
            val saved = prefs(context)
            val server = address(context)
            val access = saved.getString("access", "").orEmpty()
            val registration = saved.getString("registration", null)
            if (registration != null) runCatching { unsubscribe(server, access, registration) }
            saved.edit().clear().apply()
            FirebaseApp.getApps(context).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }?.let { app ->
                val messaging = FirebaseMessaging.getInstance()
                messaging.isAutoInitEnabled = false
                runCatching { Tasks.await(messaging.deleteToken(), 10, TimeUnit.SECONDS) }
                app.delete()
            }
        }
    }

    fun rotated(context: Context, token: String) {
        synchronized(lock) {
            val saved = prefs(context)
            val previous = saved.getString("registration", null) ?: return
            if (previous == token) return
            val server = address(context)
            val access = saved.getString("access", "").orEmpty()
            subscribe(server, access, token)
            runCatching { unsubscribe(server, access, previous) }
            saved.edit().putString("registration", token).apply()
        }
    }

    private fun subscribe(server: String, access: String, token: String) =
        request(server, access, "subscribe", JSONObject().put("kind", "android").put("value", token))

    private fun unsubscribe(server: String, access: String, token: String) =
        request(server, access, "unsubscribe", JSONObject().put("kind", "android").put("value", token))

    private fun request(server: String, access: String, path: String, body: JSONObject? = null): JSONObject {
        val conn = URI(server + "/api/" + path).toURL().openConnection() as HttpsURLConnection
        conn.instanceFollowRedirects = false
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.setRequestProperty("Authorization", "Bearer $access")
        try {
            if (body != null) {
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().encodeToByteArray()) }
            }
            val status = conn.responseCode
            val ok = status in 200..299
            val reply = (if (ok) conn.inputStream else conn.errorStream)?.use { stream ->
                val buffer = ByteArray(4096)
                val result = java.io.ByteArrayOutputStream()
                while (true) {
                    val count = stream.read(buffer)
                    if (count < 0) break
                    check(result.size() + count <= 65_536) { "Ответ шлюза слишком большой" }
                    result.write(buffer, 0, count)
                }
                runCatching { JSONObject(result.toByteArray().decodeToString()) }.getOrNull()
            }
            check(ok && reply != null) { reply?.optString("error")?.takeIf(String::isNotBlank) ?: "Шлюз не ответил ($status)" }
            return reply
        } finally {
            conn.disconnect()
        }
    }
}

class PipMessagingService : FirebaseMessagingService() {
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onNewToken(token: String) {
        runCatching { PipPush.rotated(applicationContext, token) }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        if (!PipPush.enabled(this) || (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)) return
        val body = (message.data["body"] ?: message.notification?.body)?.take(200) ?: return
        val kind = message.data["kind"]?.take(32) ?: "pip"
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = Notification.Builder(this, PipPush.channel)
            .setSmallIcon(R.drawable.ic_pip_notification).setContentTitle("Пип").setContentText(body)
            .setStyle(Notification.BigTextStyle().bigText(body)).setContentIntent(open).setAutoCancel(true).build()
        getSystemService(NotificationManager::class.java).notify(kind, 12, notification)
    }
}
