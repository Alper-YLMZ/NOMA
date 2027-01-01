using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class DesktopWindow : Form {
    readonly string data;
    readonly Process backend;
    readonly NotifyIcon tray;
    readonly LaunchScreen message;
    readonly EventWaitHandle activate;
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    WebView2 browser;
    Uri origin;
    bool quitting;
    bool disposed;
    bool initializing;
    int attempts;

    [System.Runtime.InteropServices.DllImport("shell32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
    static extern int SetCurrentProcessExplicitAppUserModelID(string id);

    internal static int Run(ProcessStartInfo start,string folder) {
        SetCurrentProcessExplicitAppUserModelID("NOMA.Desktop");
        string id;
        using(var sha=SHA256.Create()) id=BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(Path.GetFullPath(folder).ToUpperInvariant()))).Replace("-","");
        bool owner;
        using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\NomaWindow-"+id,out owner)) {
            if(!owner){signal.Set();return 0;}
            Directory.CreateDirectory(folder);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using(var child=Process.Start(start))
            using(var window=new DesktopWindow(folder,child,signal)) Application.Run(window);
        }
        return 0;
    }

    DesktopWindow(string folder, Process process, EventWaitHandle signal) {
        data=folder; backend=process; activate=signal;
        Text="NOMA"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        Size=new Size(1240,840); MinimumSize=new Size(540,480);
        BackColor=Color.FromArgb(31,28,37);
        message=new LaunchScreen(folder){Text=UiLanguage.Pick("Ouverture de NOMA…","Opening NOMA…"),Dock=DockStyle.Fill};
        Controls.Add(message);
        var menu=new ContextMenuStrip();
        var open = menu.Items.Add(UiLanguage.Pick("Ouvrir NOMA", "Open NOMA"),null,(s,e)=>RestoreWindow());
        var quit = menu.Items.Add(UiLanguage.Pick("Quitter NOMA", "Quit NOMA"),null,async(s,e)=>await Quit());
        // The user can change the language in the app while it is running.
        // Refresh on demand rather than adding file I/O to the timer.
        menu.Opening += (s,e) => {
            UiLanguage.Load(data);
            open.Text = UiLanguage.Pick("Ouvrir NOMA", "Open NOMA");
            quit.Text = UiLanguage.Pick("Quitter NOMA", "Quit NOMA");
        };
        tray=new NotifyIcon{Icon=Icon,Text="NOMA",Visible=true,ContextMenuStrip=menu};
        tray.DoubleClick+=(s,e)=>RestoreWindow();
        timer.Interval=250;
        timer.Tick+=(s,e)=>Tick();
        timer.Start();
    }
    void Tick() {
        if(activate.WaitOne(0)) RestoreWindow();
        if(origin!=null){
            if(backend.HasExited || !File.Exists(Path.Combine(data,"session.json"))){quitting=true;Close();}
            return;
        }
        try {
            var raw=File.ReadAllText(Path.Combine(data,"session.json"));
            var session=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(raw);
            Uri address=new Uri((string)session["url"]);
            if(Convert.ToInt32(session["pid"])==backend.Id && address.Scheme=="http" && address.Host=="127.0.0.1" && address.AbsolutePath=="/"){
                origin=address;
                if(Visible) OpenView();
            }
        } catch(IOException){} catch(ArgumentException){} catch(InvalidOperationException){}
        if(origin==null && (backend.HasExited || ++attempts>=240)){
            timer.Stop();message.Text=UiLanguage.Pick(
                "Le service local n’a pas démarré. Vérifiez le journal noma.log dans le dossier de données.",
                "The local service did not start. Check noma.log in the data folder.");
            quitting=true;
        }
    }
    async void OpenView() {
        if(origin==null || browser!=null || initializing || IsDisposed)return;
        initializing=true;message.Visible=true;
        var view=new WebView2 {Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor};
        browser=view;
        try {
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"webview"),null);
            if(view.IsDisposed)return;
            Controls.Add(view);message.BringToFront();
            await view.EnsureCoreWebView2Async(env);
            if(view.IsDisposed)return;
            view.CoreWebView2.Settings.AreHostObjectsAllowed=false;
            view.CoreWebView2.Settings.IsWebMessageEnabled=false;
            view.CoreWebView2.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            view.CoreWebView2.DownloadStarting+=SaveLocalExport;
            view.CoreWebView2.NavigationStarting+=(s,e)=>{
                Uri url;
                if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out url) || url.GetLeftPart(UriPartial.Authority)!=origin.GetLeftPart(UriPartial.Authority)){
                    e.Cancel=true;
                    if(e.IsUserInitiated) External(url);
                }
            };
            view.CoreWebView2.NewWindowRequested+=(s,e)=>{e.Handled=true;Uri url;if(e.IsUserInitiated && Uri.TryCreate(e.Uri,UriKind.Absolute,out url)) External(url);};
            view.CoreWebView2.DOMContentLoaded+=(s,e)=>{if(!view.IsDisposed){view.BringToFront();message.Visible=false;}};
            view.Source=origin;
        } catch(Exception error){
            if(!IsDisposed){
                message.Visible=true;
                message.Text=UiLanguage.Pick(
                    "La fenêtre intégrée nécessite Microsoft Edge WebView2. Vous pouvez continuer dans votre navigateur.",
                    "The desktop window requires Microsoft Edge WebView2. You can continue in your browser.");
                message.BringToFront();
                var fallback=new Button {Text=UiLanguage.Pick("Ouvrir NOMA dans le navigateur","Open NOMA in your browser"),Dock=DockStyle.Bottom,Height=48};
                fallback.Click+=(s,e)=>External(origin);
                Controls.Add(fallback);fallback.BringToFront();
                System.Diagnostics.Trace.WriteLine(error.GetType().Name);
            }
        } finally {initializing=false;if(Visible && browser==null && !IsDisposed)OpenView();}
    }
    // Local, explicit exports get the Windows save dialog. Do not mask the
    // browser's security UI for any download from a different origin.
    void SaveLocalExport(object sender, CoreWebView2DownloadStartingEventArgs e) {
        string uri=e.DownloadOperation.Uri;
        string sameOrigin="blob:"+origin.GetLeftPart(UriPartial.Authority)+"/";
        bool png=uri.StartsWith("data:image/png;base64,", StringComparison.OrdinalIgnoreCase);
        if(!png && !uri.StartsWith(sameOrigin,StringComparison.Ordinal)) return;
        string file=Path.GetFileName(e.ResultFilePath);
        string ext=Path.GetExtension(file).ToLowerInvariant();
        if(png && ext!=".png") return;
        if(!new HashSet<string>{".zip",".bundle",".docx",".pdf",".md",".gz",".png",".json"}.Contains(ext)) return;
        var deferral=e.GetDeferral();
        e.Handled=true;
        try {
            BeginInvoke((Action)delegate {
                try {
                    if(IsDisposed || quitting || !Visible) { e.Cancel=true; return; }
                    using(var dialog=new SaveFileDialog()){
                        UiLanguage.Load(data);
                        dialog.Title=UiLanguage.Pick("Enregistrer l’export de NOMA","Save NOMA export");
                        dialog.FileName=file;
                        dialog.InitialDirectory=Path.GetDirectoryName(e.ResultFilePath);
                        dialog.DefaultExt=ext.Substring(1);
                        string format = ext.Substring(1).ToUpperInvariant();
                        dialog.Filter=UiLanguage.Pick("Fichier "+format,format+" file")+"|*"+ext;
                        dialog.RestoreDirectory=true;
                        dialog.AddExtension=true;
                        dialog.OverwritePrompt=false;
                        dialog.CheckPathExists=true;
                        dialog.ValidateNames=true;
                        while(dialog.ShowDialog(this)==DialogResult.OK){
                            if(String.Equals(Path.GetExtension(dialog.FileName),ext,StringComparison.OrdinalIgnoreCase)
                                    && !File.Exists(dialog.FileName)){
                                e.ResultFilePath=Path.GetFullPath(dialog.FileName);
                                return;
                            }
                            MessageBox.Show(this,UiLanguage.Pick(
                                "Choisissez un nouveau nom en "+ext+" pour conserver les fichiers existants.",
                                "Choose a new file name ending in "+ext+" to keep your existing files."),
                                UiLanguage.Pick("Nom de l’export","Export file name"),MessageBoxButtons.OK,MessageBoxIcon.Information);
                        }
                        e.Cancel=true;
                    }
                } catch(Exception error) {
                    e.Cancel=true;
                    Trace.WriteLine(error.GetType().Name);
                    if(!IsDisposed) MessageBox.Show(this,UiLanguage.Pick("L’export a échoué. Vérifiez le chemin choisi.","Export failed. Check the selected path."),"NOMA");
                } finally {deferral.Complete();}
            });
        } catch(InvalidOperationException) {e.Cancel=true;deferral.Complete();}
    }
    static void External(Uri url){
        if(url!=null && (url.Scheme=="https" || url.Scheme=="http"))Process.Start(new ProcessStartInfo(url.AbsoluteUri){UseShellExecute=true});
    }
    void RestoreWindow(){
        Show();if(WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
        Activate();OpenView();
    }
    async Task Quit(){
        if(origin==null){message.Text=UiLanguage.Pick("Démarrage en cours…","Starting up…");return;}
        try{
            await Task.Run(()=>{
                var cookies=new CookieContainer();
                var get=(HttpWebRequest)WebRequest.Create(origin);
                get.Proxy=null;get.Timeout=3000;get.CookieContainer=cookies;
                using(get.GetResponse()){}
                var stop=(HttpWebRequest)WebRequest.Create(new Uri(origin,"api/quit"));
                stop.Proxy=null;stop.Timeout=3000;stop.CookieContainer=cookies;stop.Method="POST";
                stop.Headers["X-Noma-Client"]="1";stop.ContentType="application/json";stop.ContentLength=2;
                using(var output=stop.GetRequestStream())output.Write(new byte[]{123,125},0,2);
                using(stop.GetResponse()){}
            });
            if(!IsDisposed){quitting=true;Close();}
        }catch(WebException){if(!IsDisposed)MessageBox.Show(UiLanguage.Pick("Le service local ne répond pas.","The local service is not responding."),"NOMA");}
    }
    protected override void OnFormClosing(FormClosingEventArgs e){
        if(!quitting && (e.CloseReason==CloseReason.UserClosing || e.CloseReason==CloseReason.TaskManagerClosing || e.CloseReason==CloseReason.None)){
            e.Cancel=true;Hide();
            // Keep the editing session and pending Studio work alive while the UI is hidden.
        }
        base.OnFormClosing(e);
    }
    protected override void Dispose(bool disposing){
        if(disposing && !disposed){
            disposed=true;
            timer.Dispose();
            var menu=tray.ContextMenuStrip;
            tray.Visible=false;tray.Dispose();
            if(menu!=null)menu.Dispose();
        }
        base.Dispose(disposing);
    }
}

internal sealed class LaunchScreen : Control {
    readonly Bitmap mark;
    readonly Stopwatch clock=Stopwatch.StartNew();
    readonly System.Windows.Forms.Timer frames=new System.Windows.Forms.Timer();
    readonly bool motion;
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool SystemParametersInfo(uint action,uint arg,out int result,uint flags);
    internal LaunchScreen(string data){
        DoubleBuffered=true;
        int animated;
        string mode="system";
        try{mode=File.ReadAllText(Path.Combine(data,"startup-motion.txt")).Trim();}catch(IOException){}catch(UnauthorizedAccessException){}
        motion=mode=="system" && SystemParametersInfo(0x1042,0,out animated,0) && animated!=0;
        var path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"public","assets","noma-mark.png");
        using(var source=new Bitmap(path))mark=new Bitmap(source);
        bool light=Convert.ToInt32(Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1))!=0;
        BackColor=light?Color.FromArgb(241,238,247):Color.FromArgb(25,23,31);
        ForeColor=light?Color.FromArgb(65,49,78):Color.FromArgb(234,222,247);
        frames.Interval=32;frames.Tick+=(s,e)=>Invalidate();
    }
    protected override void OnVisibleChanged(EventArgs e){
        base.OnVisibleChanged(e);
        if(frames!=null)frames.Enabled=Visible && motion;
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        int size=Math.Max(64,(int)(90*e.Graphics.DpiX/96f));
        var rect=new Rectangle((Width-size)/2,(Height-size)/2-12,size,size);
        e.Graphics.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        e.Graphics.DrawImage(mark,rect);
        if(motion){
            double center=(clock.Elapsed.TotalSeconds%1.8)/1.8*1.6-.3;
            using(var attr=new System.Drawing.Imaging.ImageAttributes()){
                for(int x=0;x<size;x+=3){
                    double delta=(x/(double)size-center)/.17;
                    float glow=(float)(.25*Math.Exp(-delta*delta));
                    if(glow<.01f)continue;
                    var matrix=new System.Drawing.Imaging.ColorMatrix();matrix.Matrix40=glow;matrix.Matrix41=glow;matrix.Matrix42=glow;
                    attr.SetColorMatrix(matrix);
                    var saved=e.Graphics.Save();e.Graphics.SetClip(new Rectangle(rect.X+x,rect.Y,3,size));
                    e.Graphics.DrawImage(mark,rect,0,0,mark.Width,mark.Height,GraphicsUnit.Pixel,attr);
                    e.Graphics.Restore(saved);
                }
            }
        }
        TextRenderer.DrawText(e.Graphics,Text,Font,new Rectangle(12,rect.Bottom,Width-24,60),ForeColor,TextFormatFlags.HorizontalCenter|TextFormatFlags.WordBreak);
    }
    protected override void Dispose(bool disposing){
        if(disposing){frames.Dispose();mark.Dispose();}base.Dispose(disposing);
    }
}
