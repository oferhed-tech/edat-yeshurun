package com.oferhed.edatyeshurun

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

/**
 * עדת ישורון — מסך בית הכנסת באפליקציה.
 * טוען את מסך הווב; החיבור (כתובת מנוע + קוד גישה) נעשה במסך עצמו ונשמר ב-localStorage.
 * בלי קליטת וואטסאפ, בלי התראות, בלי גשר JS.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView

    companion object {
        const val APP_URL = "https://oferhed-tech.github.io/edat-yeshurun/"
        private val EXTERNAL_SCHEMES = setOf("whatsapp", "tel", "mailto", "sms", "smsto")
        private val EXTERNAL_HOSTS = setOf("wa.me", "api.whatsapp.com", "chat.whatsapp.com")
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val url = req.url
                val scheme = url.scheme?.lowercase() ?: return true
                if (scheme == "https" && url.host == "oferhed-tech.github.io" &&
                    url.path?.startsWith("/edat-yeshurun") == true) return false
                if (scheme in EXTERNAL_SCHEMES ||
                    (scheme == "https" && url.host in EXTERNAL_HOSTS)) {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, url)); true
                    } catch (e: Exception) { true }
                }
                if (scheme == "https") { // קישור חיצוני אחר — בדפדפן, בלי גשר
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, url)); true
                    } catch (e: Exception) { true }
                }
                return true // intent:/file:/javascript: וכו' חסומים
            }
        }
        if (savedInstanceState == null) web.loadUrl(APP_URL) else web.restoreState(savedInstanceState)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
}
