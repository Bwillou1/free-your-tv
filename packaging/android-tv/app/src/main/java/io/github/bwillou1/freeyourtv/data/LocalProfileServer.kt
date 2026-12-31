package io.github.bwillou1.freeyourtv.data

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.security.SecureRandom
import java.util.concurrent.Executors

/**
 * Temporary local Wi-Fi HTTP server used solely while the "Local profile" dialog is open.
 * Lets a phone on the same LAN upload a profile.json without typing URLs on a TV remote.
 * Protected by a random 4-digit PIN per session, capped at 256 KB, zero external servers.
 */
class LocalProfileServer(
    private val context: Context,
    private val locale: String,
    private val onSaved: () -> Unit
) {
    val pin: String = String.format("%04d", SecureRandom().nextInt(10000))
    var port: Int = 8765
        private set

    @Volatile
    private var running = false
    private var serverSocket: ServerSocket? = null
    private val executor = Executors.newCachedThreadPool()

    fun getDisplayUrl(): String {
        val ip = findLanIpv4() ?: "127.0.0.1"
        return "http://$ip:$port"
    }

    fun start(): Boolean {
        if (running) return true
        return try {
            val ss = ServerSocket(0) // ephemeral safe port; fallback to 8765 if preferred
            ss.reuseAddress = true
            port = ss.localPort
            serverSocket = ss
            running = true
            executor.execute { acceptLoop(ss) }
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun stop() {
        running = false
        runCatching { serverSocket?.close() }
        serverSocket = null
        executor.shutdownNow()
    }

    private fun acceptLoop(ss: ServerSocket) {
        while (running && !ss.isClosed) {
            val client = runCatching { ss.accept() }.getOrNull() ?: break
            executor.execute { handleClient(client) }
        }
    }

    private fun handleClient(socket: Socket) {
        socket.soTimeout = 5000
        try {
            val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
            val requestLine = reader.readLine() ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            var contentLength = 0
            while (true) {
                val line = reader.readLine() ?: break
                if (line.isEmpty()) break
                if (line.startsWith("Content-Length:", ignoreCase = true)) {
                    contentLength = line.substringAfter(':').trim().toIntOrNull() ?: 0
                }
            }

            if (method == "GET") {
                sendResponse(socket, "200 OK", "text/html; charset=utf-8", buildHtmlPage())
                return
            }

            if (method == "POST") {
                if (contentLength <= 0 || contentLength > MAX_BODY_BYTES) {
                    sendResponse(socket, "400 Bad Request", "text/plain; charset=utf-8", "Invalid payload size")
                    return
                }
                val buf = CharArray(contentLength)
                var readTotal = 0
                while (readTotal < contentLength) {
                    val n = reader.read(buf, readTotal, contentLength - readTotal)
                    if (n <= 0) break
                    readTotal += n
                }
                val body = String(buf, 0, readTotal)
                val fields = parseFormBody(body)
                val sentPin = fields["pin"].orEmpty().trim()
                val jsonRaw = fields["json"].orEmpty().trim()

                if (!constantTimeEquals(sentPin, pin)) {
                    sendResponse(socket, "403 Forbidden", "text/plain; charset=utf-8", "Invalid PIN")
                    return
                }
                if (jsonRaw.isEmpty() || jsonRaw.length > MAX_PROFILE_BYTES) {
                    sendResponse(socket, "400 Bad Request", "text/plain; charset=utf-8", "Invalid JSON size")
                    return
                }
                val validJson = runCatching { JSONObject(jsonRaw) }.getOrNull()
                if (validJson == null) {
                    sendResponse(socket, "400 Bad Request", "text/plain; charset=utf-8", "Malformed JSON")
                    return
                }
                val file = LocalProfile.localFile(context) ?: run {
                    sendResponse(socket, "500 Internal Server Error", "text/plain; charset=utf-8", "Storage unavailable")
                    return
                }
                file.writeText(validJson.toString(2), Charsets.UTF_8)
                sendResponse(socket, "200 OK", "text/plain; charset=utf-8", "OK")
                onSaved()
                return
            }

            sendResponse(socket, "405 Method Not Allowed", "text/plain; charset=utf-8", "Method Not Allowed")
        } catch (_: Throwable) {
            // Ignore dropped client sockets
        } finally {
            runCatching { socket.close() }
        }
    }

    private fun parseFormBody(body: String): Map<String, String> {
        val map = HashMap<String, String>()
        for (pair in body.split('&')) {
            val idx = pair.indexOf('=')
            if (idx <= 0) continue
            val k = runCatching { URLDecoder.decode(pair.substring(0, idx), "UTF-8") }.getOrNull() ?: continue
            val v = runCatching { URLDecoder.decode(pair.substring(idx + 1), "UTF-8") }.getOrNull() ?: ""
            map[k] = v
        }
        return map
    }

    private fun sendResponse(socket: Socket, status: String, contentType: String, body: String) {
        val bytes = body.toByteArray(Charsets.UTF_8)
        val headers = "HTTP/1.1 $status\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: ${bytes.size}\r\n" +
            "Connection: close\r\n\r\n"
        socket.getOutputStream().apply {
            write(headers.toByteArray(Charsets.UTF_8))
            write(bytes)
            flush()
        }
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        if (a.length != b.length) return false
        var diff = 0
        for (i in a.indices) diff = diff or (a[i].code xor b[i].code)
        return diff == 0
    }

    private fun findLanIpv4(): String? {
        return runCatching {
            val ifaces = NetworkInterface.getNetworkInterfaces() ?: return null
            for (iface in ifaces) {
                if (!iface.isUp || iface.isLoopback) continue
                for (addr in iface.inetAddresses) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress && addr.isSiteLocalAddress) {
                        return addr.hostAddress
                    }
                }
            }
            null
        }.getOrNull()
    }

    private fun buildHtmlPage(): String {
        val title = if (locale == "fr") "FreeYourTV · Profil local" else "FreeYourTV · Local Profile"
        val hint = when (locale) {
            "fr" -> "Entrez le code PIN affiché sur la TV, puis collez ou déposez votre profile.json. StreamGuard reste actif : tout lien bloqué/DRM/identifiant sera ignoré. Vous êtes seul responsable de la légalité et de la sécurité des sources ajoutées."
            "es" -> "Introduce el PIN mostrado en la TV y pega o sube tu profile.json. StreamGuard sigue activo. Eres el único responsable de la legalidad y seguridad de las fuentes."
            "de" -> "Gib die PIN vom TV ein und füge deine profile.json ein. StreamGuard bleibt aktiv. Du bist allein verantwortlich für Rechtmäßigkeit und Sicherheit."
            else -> "Enter the PIN shown on your TV, then paste or upload your profile.json. StreamGuard stays active and skips blocked, DRM, or credential URLs. You are solely responsible for verifying every added stream is authorized and safe."
        }
        val btnLabel = when (locale) {
            "fr" -> "Envoyer à la TV"
            "es" -> "Enviar a la TV"
            "de" -> "An TV senden"
            else -> "Send to TV"
        }
        return """<!doctype html><html lang="$locale"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>$title</title>
<style>body{margin:0;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;padding:20px;max-width:640px;margin-inline:auto}h1{font-size:22px;margin:0 0 8px}p{color:#a1a1aa;font-size:14px;line-height:1.5}input,textarea{width:100%;box-sizing:border-box;background:#18181b;color:#f4f4f5;border:1px solid #27272a;border-radius:10px;padding:12px;font-size:15px;margin:8px 0}textarea{min-height:190px;font-family:monospace;font-size:13px}button{width:100%;background:#f4f4f5;color:#09090b;border:0;border-radius:10px;padding:14px;font-size:16px;font-weight:600;cursor:pointer;margin-top:8px}#msg{margin-top:12px;font-size:14px}</style>
</head><body><h1>$title</h1><p>$hint</p>
<label>PIN</label><input id="pin" inputmode="numeric" maxlength="4" placeholder="0000">
<label>profile.json</label><input type="file" id="file" accept=".json,application/json">
<textarea id="json" placeholder='{"extraBlocklist":[],"hiddenChannels":[],"customChannels":[]}'></textarea>
<button id="send">$btnLabel</button><div id="msg"></div>
<script>
document.getElementById('file').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{document.getElementById('json').value=r.result};r.readAsText(f)});
document.getElementById('send').addEventListener('click',async()=>{const msg=document.getElementById('msg');const body=new URLSearchParams({pin:document.getElementById('pin').value,json:document.getElementById('json').value});const res=await fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});msg.textContent=res.ok?'Saved! Close the dialog on your TV.':'Error: '+await res.text()});
</script></body></html>"""
    }

    companion object {
        private const val MAX_PROFILE_BYTES = 256 * 1024
        private const val MAX_BODY_BYTES = 320 * 1024
    }
}
