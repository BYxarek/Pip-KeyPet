package com.keypet.pip

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayInputStream
import org.json.JSONObject

internal class AstryxPanel(context: Context, receive: (JSONObject) -> Unit) {
    private val origin = "https://appassets.androidplatform.net"
    private val page = "$origin/panel/mobile.html"
    private val assets = WebViewAssetLoader.Builder()
        .addPathHandler("/panel/", WebViewAssetLoader.AssetsPathHandler(context))
        .build()
    private var reply: JavaScriptReplyProxy? = null
    private var snapshot = "{}"
    val canMessage = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
    val view = WebView(context).also { initialize(it, receive) }

    @SuppressLint("SetJavaScriptEnabled")
    private fun initialize(view: WebView, receive: (JSONObject) -> Unit) {
        view.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            domStorageEnabled = true
        }
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                return assets.shouldInterceptRequest(request.url)
                    ?: WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(byteArrayOf()))
            }
        }
        if (canMessage) {
            WebViewCompat.addWebMessageListener(view, "PipNative", setOf(origin)) { source, message, _, main, proxy ->
                if (!main || source.url != page) return@addWebMessageListener
                val data = message.data?.takeIf { it.length <= 4096 } ?: return@addWebMessageListener
                val payload = runCatching { JSONObject(data) }.getOrNull() ?: return@addWebMessageListener
                if (payload.optString("action") == "ready") {
                    reply = proxy
                    proxy.postMessage(snapshot)
                } else receive(payload)
            }
        }
        view.loadUrl(page)
    }

    fun render(value: JSONObject) {
        val next = value.toString()
        if (snapshot == next) return
        snapshot = next
        reply?.postMessage(next)
    }

    fun destroy() {
        reply = null
        view.destroy()
    }
}
