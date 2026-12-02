using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher
{
    private const int Port = 49371;
    private const string Host = "127.0.0.1:49371";
    private const string Url = "http://" + Host + "/";
    private const string AppName = "Практикум 1С";

    private sealed class Asset
    {
        internal readonly string Type;
        internal readonly byte[] Bytes;

        internal Asset(string type, byte[] bytes)
        {
            Type = type;
            Bytes = bytes;
        }
    }

    private static readonly Dictionary<string, Asset> Assets = new Dictionary<string, Asset>(StringComparer.Ordinal);
    private static readonly Semaphore Clients = new Semaphore(32, 32);

    [STAThread]
    private static int Main(string[] args)
    {
        bool serveOnly = Array.IndexOf(args, "--serve") >= 0;
        using (var mutex = new Mutex(false, "Local\\Practice1c.Browser.49371.84e8ce59"))
        {
            bool owner;
            try { owner = mutex.WaitOne(0); }
            catch (AbandonedMutexException) { owner = true; }

            if (!owner)
            {
                if (!serveOnly) OpenBrowser();
                return 0;
            }

            var listener = new TcpListener(IPAddress.Loopback, Port);
            try
            {
                foreach (var item in new[] {
                    new[] { "index.html", "text/html; charset=utf-8" },
                    new[] { "style.css", "text/css; charset=utf-8" },
                    new[] { "app.mjs", "text/javascript; charset=utf-8" },
                    new[] { "engine.mjs", "text/javascript; charset=utf-8" },
                    new[] { "editor.mjs", "text/javascript; charset=utf-8" },
                    new[] { "view.mjs", "text/javascript; charset=utf-8" },
                    new[] { "screens.mjs", "text/javascript; charset=utf-8" },
                    new[] { "bank.json", "application/json; charset=utf-8" },
                    new[] { "hero.webp", "image/webp" },
                    new[] { "practice.ico", "image/x-icon" },
                    new[] { "source.pdf", "application/pdf" },
                })
                {
                    using (var resource = ReadResource(item[0]))
                    using (var data = new MemoryStream())
                    {
                        resource.CopyTo(data);
                        Assets.Add("/" + item[0], new Asset(item[1], data.ToArray()));
                    }
                }
                Assets.Add("/", Assets["/index.html"]);
                Assets.Add("/favicon.ico", Assets["/practice.ico"]);
                listener.Server.ExclusiveAddressUse = true;
                listener.Start(32);

                var thread = new Thread(() => AcceptClients(listener)) { IsBackground = true };
                thread.Start();
                if (serveOnly)
                {
                    thread.Join();
                    return 0;
                }

                Application.EnableVisualStyles();
                using (var imageStream = ReadResource("practice.ico"))
                using (var trayIcon = new Icon(imageStream))
                using (var menu = new ContextMenuStrip())
                using (var tray = new NotifyIcon { Text = AppName, Icon = trayIcon, ContextMenuStrip = menu })
                {
                    menu.Items.Add("Открыть в браузере", null, (sender, eventArgs) => OpenBrowser());
                    menu.Items.Add("Завершить работу", null, (sender, eventArgs) => Application.ExitThread());
                    tray.DoubleClick += (sender, eventArgs) => OpenBrowser();
                    tray.Visible = true;
                    OpenBrowser();
                    Application.Run();
                    tray.Visible = false;
                }
                return 0;
            }
            catch (Exception exception)
            {
                if (!serveOnly)
                {
                    MessageBox.Show("Не удалось запустить приложение.\n" + exception.Message, AppName,
                        MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                return 1;
            }
            finally
            {
                listener.Stop();
                mutex.ReleaseMutex();
            }
        }
    }

    private static Stream ReadResource(string name)
    {
        var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (stream == null) throw new InvalidOperationException("В сборке отсутствует файл " + name + ".");
        return stream;
    }

    private static void OpenBrowser()
    {
        try { Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true }); }
        catch (Exception)
        {
            MessageBox.Show("Откройте " + Url + " в браузере.", AppName,
                MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private static void AcceptClients(TcpListener listener)
    {
        while (true)
        {
            TcpClient client;
            try { client = listener.AcceptTcpClient(); }
            catch (SocketException) { return; }
            catch (ObjectDisposedException) { return; }

            if (!Clients.WaitOne(0))
            {
                client.Close();
                continue;
            }

            ThreadPool.QueueUserWorkItem(_ =>
            {
                try { Serve(client); }
                catch (IOException) { }
                catch (SocketException) { }
                finally
                {
                    client.Close();
                    Clients.Release();
                }
            });
        }
    }

    private static void Serve(TcpClient client)
    {
        client.ReceiveTimeout = 4000;
        client.SendTimeout = 4000;
        using (var stream = client.GetStream())
        {
            string request = ReadRequest(stream);
            if (request == null) return;
            var lines = request.Split(new[] { "\r\n" }, StringSplitOptions.None);
            var first = lines[0].Split(' ');
            if (first.Length != 3 || (first[0] != "GET" && first[0] != "HEAD"))
            {
                Respond(stream, "405 Method Not Allowed", "Allow: GET, HEAD\r\n", null, true);
                return;
            }
            bool head = first[0] == "HEAD";
            bool authorizedHost = false;
            foreach (var line in lines)
            {
                if (!line.StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) continue;
                if (authorizedHost || !line.Substring(5).Trim().Equals(Host, StringComparison.OrdinalIgnoreCase))
                {
                    Respond(stream, "400 Bad Request", "", null, head);
                    return;
                }
                authorizedHost = true;
            }
            if (!authorizedHost)
            {
                Respond(stream, "400 Bad Request", "", null, head);
                return;
            }

            Asset asset;
            if (Assets.TryGetValue(first[1].Split('?')[0], out asset))
            {
                string headers = "Content-Type: " + asset.Type + "\r\n";
                Respond(stream, "200 OK", headers, asset.Bytes, head);
            }
            else Respond(stream, "404 Not Found", "", null, head);
        }
    }

    private static string ReadRequest(Stream stream)
    {
        var buffer = new byte[8192];
        int size = 0;
        while (size < buffer.Length)
        {
            int read = stream.Read(buffer, size, buffer.Length - size);
            if (read == 0) return null;
            int end = size + read;
            for (int i = Math.Max(0, size - 3); i + 3 < end; i++)
            {
                if (buffer[i] == 13 && buffer[i + 1] == 10 && buffer[i + 2] == 13 && buffer[i + 3] == 10)
                    return Encoding.ASCII.GetString(buffer, 0, i);
            }
            size = end;
        }
        return null;
    }

    private static void Respond(Stream stream, string status, string headers, byte[] body, bool head)
    {
        var header = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\n" + headers +
            "Connection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n" +
            "X-Content-Type-Options: nosniff\r\n" +
            "Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'\r\n" +
            "Content-Length: " + (body == null ? 0 : body.Length) + "\r\n\r\n");
        stream.Write(header, 0, header.Length);
        if (!head && body != null) stream.Write(body, 0, body.Length);
    }
}
