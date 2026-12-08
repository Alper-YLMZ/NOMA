using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Threading;
using System.Windows.Forms;
using System.Collections.Generic;

[assembly: AssemblyVersion("0.6.0.0")]
[assembly: AssemblyFileVersion("0.6.0.0")]

// Standard .NET Framework installer. No native bootstrap extraction, elevation,
// service registration, driver install, shell command construction or firewall edits.
class NomaSetup : Form {
    TextBox directory;
    CheckBox shortcut;
    Button install;
    Button browse;
    Label status;
    ProgressBar progress;
    string installed;
    static string DefaultPath {
        get { return InstallSupport.ExistingInstall() ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "NOMA"); }
    }

    NomaSetup() {
        var iris = Color.FromArgb(107, 73, 132);
        var ink = Color.FromArgb(48, 40, 61);
        var secondary = Color.FromArgb(82, 72, 96);
        Text = "Installer NOMA · " + InstallSupport.Version;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(680, 520);
        MinimumSize = new Size(360, 300);
        BackColor = Color.FromArgb(249, 246, 252);
        ForeColor = ink;
        Font = new Font("Century Gothic", 11);
        AutoScaleMode = AutoScaleMode.Font;
        Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);

        var viewport = new Panel { Dock = DockStyle.Fill, AutoScroll = true };
        var layout = new TableLayoutPanel {
            Dock = DockStyle.Top, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(28, 22, 28, 22), ColumnCount = 1
        };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        var banner = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, WrapContents = false, Padding = new Padding(16), BackColor = Color.FromArgb(48,39,62), Margin = new Padding(0,0,0,12) };
        banner.Controls.Add(new PictureBox { Image = Icon.ToBitmap(), BackColor = Color.FromArgb(242,235,249), Padding = new Padding(5), SizeMode = PictureBoxSizeMode.Zoom, Size = new Size(46,46), Margin = new Padding(0,1,12,1) });
        var title = new Label { Text = "NOMA", Font = new Font(Font.FontFamily, 23, FontStyle.Bold), ForeColor = Color.White, AutoSize = true };
        banner.Controls.Add(title);
        var headline = new Label { Text = "Installer NOMA", Font = new Font(Font.FontFamily, 16, FontStyle.Bold), AutoSize = true, Margin = new Padding(3, 10, 3, 4) };
        var introduction = new Label {
            Text = "Au premier lancement, NOMA prépare les modèles adaptés à cet ordinateur.",
            ForeColor = secondary, AutoSize = true, Margin = new Padding(3, 4, 3, 20)
        };
        var location = new TableLayoutPanel { ColumnCount = 2, Dock = DockStyle.Top, AutoSize = true, Margin = new Padding(0) };
        location.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        location.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        directory = new TextBox { Text = DefaultPath, Anchor = AnchorStyles.Left | AnchorStyles.Right, AccessibleName = "Dossier d’installation" };
        browse = new Button { Text = "Parcourir…", AutoSize = true, Padding = new Padding(8, 4, 8, 4) };
        browse.Click += (sender, args) => {
            using (var dialog = new FolderBrowserDialog()) {
                dialog.Description = "Choisissez le dossier parent de NOMA";
                if (dialog.ShowDialog(this) == DialogResult.OK)
                    directory.Text = Path.Combine(dialog.SelectedPath, "NOMA");
            }
        };
        location.Controls.Add(directory, 0, 0);
        location.Controls.Add(browse, 1, 0);
        shortcut = new CheckBox { Text = "Créer un raccourci sur le Bureau", Checked = true, AutoSize = true, Margin = new Padding(3, 12, 3, 10) };
        status = new Label { Text = "Le setup n’installe aucun pilote ni service Windows.", ForeColor = secondary, AutoSize = true, Margin = new Padding(3, 10, 3, 5) };
        progress = new ProgressBar { Dock = DockStyle.Top, Height = 10, Style = ProgressBarStyle.Continuous, Visible = false, AccessibleName = "Avancement de l’installation" };
        install = new Button {
            Text = "Installer NOMA", BackColor = iris, ForeColor = Color.White, FlatStyle = FlatStyle.Flat,
            AutoSize = true, Padding = new Padding(17, 7, 17, 7), Anchor = AnchorStyles.Right,
            Margin = new Padding(0, 18, 3, 0), UseVisualStyleBackColor = false
        };
        install.FlatAppearance.BorderSize = 0;
        var locationLabel = new Label { Text = "Dossier d’installation", AutoSize = true };
        var back = new Button {
            Text = "Retour", AutoSize = true, FlatStyle = FlatStyle.Flat, Visible = false,
            Anchor = AnchorStyles.Left, Padding = new Padding(12, 6, 12, 6), Margin = new Padding(0)
        };
        back.FlatAppearance.BorderColor = Color.FromArgb(196, 184, 206);
        var actions = new TableLayoutPanel { ColumnCount = 2, Dock = DockStyle.Top, AutoSize = true, Margin = new Padding(3, 10, 3, 0) };
        actions.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        actions.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        install.Margin = new Padding(0);
        actions.Controls.Add(back, 0, 0);
        actions.Controls.Add(install, 1, 0);
        var rows = new Control[] { banner, headline, introduction, locationLabel, location, shortcut, status, progress };
        for (int index = 0; index < rows.Length; index++) {
            layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            layout.Controls.Add(rows[index], 0, index);
        }
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.Controls.Add(actions, 0, rows.Length + 1);
        viewport.Controls.Add(layout);
        Controls.Add(viewport);
        viewport.ClientSizeChanged += (sender, args) => layout.MinimumSize = new Size(0, viewport.ClientSize.Height);
        AcceptButton = install;
        bool configured = false, working = false, commitStarted = false;
        Action<bool> selectPage = options => {
            configured = options;
            location.Visible = locationLabel.Visible = shortcut.Visible = back.Visible = options;
            headline.Text = options ? "Options d’installation" : "Votre assistant local";
            introduction.Text = options ? "Choisissez où installer l’application et ses raccourcis." : "Discutez, travaillez sur vos documents et développez dans Studio depuis votre ordinateur.";
            status.Text = options ? "Les conversations et les modèles existants sont conservés." : "À la première ouverture, le calibrage mesure les performances de votre machine.";
            install.Text = options ? "Installer NOMA" : "Continuer";
        };
        selectPage(false);
        back.Click += (sender,args) => selectPage(false);
        CancellationTokenSource cancellation = null;
        FormClosing += (sender,args) => {
            if (!working) return;
            args.Cancel = true;
            if (!commitStarted && cancellation != null) { cancellation.Cancel(); status.Text = "Interruption de la préparation…"; }
        };
        layout.SizeChanged += (sender, args) => {
            var wrap = new Size(Math.Max(160, layout.ClientSize.Width - layout.Padding.Horizontal - SystemInformation.VerticalScrollBarWidth - 8), 0);
            introduction.MaximumSize = wrap;
            status.MaximumSize = wrap;
        };
        var workingArea = Screen.FromPoint(Cursor.Position).WorkingArea;
        Load += (sender, args) => {
            Size = new Size(Math.Min(Width, workingArea.Width - 24), Math.Min(Height, workingArea.Height - 24));
        };
        install.Click+=async(s,e)=>{
            if(installed!=null){Process.Start(new ProcessStartInfo(Path.Combine(installed,"NOMA.exe")){WorkingDirectory=installed});Close();return;}
            if(!configured){selectPage(true);return;}
            install.Enabled=false;directory.Enabled=false;browse.Enabled=false;shortcut.Enabled=false;
            progress.Visible=true;status.Text="Installation des fichiers de NOMA…";
            string path=directory.Text;bool makeShortcut=shortcut.Checked;
            try{
                string target=InstallSupport.Root(path);
                bool closeRunning=InstallSupport.Running(target);
                if(closeRunning && MessageBox.Show(this,"NOMA fonctionne encore en arrière-plan.\n\nLa fermer pour mettre à jour l’application ? Une réponse en cours sera interrompue ; vos discussions et modèles seront conservés.","Mettre à jour NOMA",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
                working=true; back.Visible=false; location.Visible=locationLabel.Visible=shortcut.Visible=false;
                cancellation=new CancellationTokenSource();commitStarted=false;
                headline.Text="Installation en cours"; introduction.Text=target;
                var updates = new Progress<Tuple<int,string>>(item=>{
                    progress.Value=item.Item1; status.Text=item.Item2;
                    if(item.Item1>=75)commitStarted=true;
                });
                await Task.Run(()=>Install(target,makeShortcut,closeRunning,updates,cancellation.Token));
                installed=target;headline.Text="Votre espace est prêt";introduction.Text="Ouvrez NOMA pour retrouver votre espace ou personnaliser votre première session.";
                status.Text="Installation terminée. Vos données existantes sont conservées.";install.Text="Ouvrir NOMA";
            }
            catch(OperationCanceledException){selectPage(true);status.Text="Préparation interrompue avant le remplacement des fichiers.";}
            catch(Exception exception){selectPage(true);MessageBox.Show(this,exception.Message,"Installation interrompue",MessageBoxButtons.OK,MessageBoxIcon.Error);status.Text="Vérifiez le dossier puis relancez l’installation.";}
            finally{
                working=false;if(cancellation!=null){cancellation.Dispose();cancellation=null;}
                install.Enabled=true;progress.Visible=false;
                directory.Enabled=browse.Enabled=shortcut.Enabled=installed==null;
                if(installed==null && status.Text=="Installation des fichiers de NOMA…")status.Text="Choisissez le dossier d’installation.";
            }
        };
    }

    static void Install(string location,bool makeShortcut,bool closeRunning=false,IProgress<Tuple<int,string>> progress=null,CancellationToken cancel=default(CancellationToken)) {
        Action<int,string> report=(percent,message)=>{if(progress!=null)progress.Report(Tuple.Create(percent,message));};
        report(0,"Vérification de l’intégrité du programme…");
        string target = InstallSupport.Root(location);
        using (var mutex = new Mutex(false, "Local\\NOMA-Setup-" + InstallSupport.Id(target))) {
            bool acquired;
            try { acquired = mutex.WaitOne(0); }
            catch (AbandonedMutexException) { acquired = true; }
            if (!acquired) throw new IOException("Une installation est déjà en cours dans ce dossier.");
            try { InstallLocked(target, makeShortcut, closeRunning, report, cancel); }
            finally { mutex.ReleaseMutex(); }
        }
    }

    static void InstallLocked(string target, bool makeShortcut, bool closeRunning,
                              Action<int,string> report, CancellationToken cancel) {
        Directory.CreateDirectory(target);
        var files = new List<string>();
        var owned = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        string previous = Path.Combine(target, InstallSupport.ManifestName);
        if (File.Exists(previous)) {
            var old = InstallSupport.Json.Deserialize<InstallSupport.Manifest>(File.ReadAllText(previous));
            if (old == null || old.Product != "NOMA" || old.Files == null ||
                !String.Equals(old.Root, target, StringComparison.OrdinalIgnoreCase))
                throw new IOException("Le manifeste de l’installation existante est invalide.");
            foreach (string relative in old.Files) {
                if (relative == InstallSupport.ManifestName) continue;
                InstallSupport.OwnedPath(target,relative);
                owned.Add(relative);
            }
        }
        string stage = Path.Combine(Path.GetDirectoryName(target), ".noma-setup-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var assembly = Assembly.GetExecutingAssembly();
        try {
            using (var payload = assembly.GetManifestResourceStream("NomaPayload"))
            using (var expected = new StreamReader(assembly.GetManifestResourceStream("NomaPayloadHash"))) {
                using (var sha = SHA256.Create()) {
                    string actual = BitConverter.ToString(sha.ComputeHash(payload)).Replace("-", "").ToLowerInvariant();
                    if (actual != expected.ReadToEnd().Trim()) throw new IOException("L’archive d’installation est endommagée.");
                }
                payload.Position = 0;
                using (var archive = new ZipArchive(payload, ZipArchiveMode.Read)) {
                    long total = 0, done = 0;
                    int last = -1;
                    foreach (var entry in archive.Entries) total += entry.Length;
                    foreach (var entry in archive.Entries) {
                        cancel.ThrowIfCancellationRequested();
                        string relative = entry.FullName.Replace('/', '\\');
                        if (relative.StartsWith("NOMA\\",StringComparison.Ordinal)) relative = relative.Substring(5);
                        if (relative.Length == 0) continue;
                        string final = InstallSupport.OwnedPath(target,relative);
                        string destination = InstallSupport.OwnedPath(stage,relative);
                        if (entry.Name.Length == 0) { Directory.CreateDirectory(destination); continue; }
                        if (File.Exists(final) && !owned.Contains(relative))
                            throw new IOException("Un fichier extérieur à NOMA existe déjà dans le dossier choisi : " + relative);
                        Directory.CreateDirectory(Path.GetDirectoryName(destination));
                        using (var input = entry.Open())
                        using (var output = new FileStream(destination,FileMode.CreateNew,FileAccess.Write))
                            input.CopyTo(output);
                        files.Add(relative);
                        done += entry.Length;
                        int percent = 5 + (int)(69 * done / Math.Max(1L,total));
                        if (percent != last) { report(percent,"Préparation de " + relative); last = percent; }
                    }
                }
            }
            if (!File.Exists(Path.Combine(stage,"NOMA.exe"))) throw new IOException("L’exécutable NOMA est absent de l’archive.");
            cancel.ThrowIfCancellationRequested();
            InstallSupport.EnsureStopped(target,closeRunning);
            cancel.ThrowIfCancellationRequested();
        } catch { Directory.Delete(stage,true); throw; }

        string menu = InstallSupport.StartMenu(target);
        var links = new Dictionary<string,string> {
            {Path.Combine(menu,"NOMA.lnk"), Path.Combine(target,"NOMA.exe")},
            {Path.Combine(menu,"Désinstaller NOMA.lnk"), Path.Combine(target,"Uninstall.exe")}
        };
        if (makeShortcut) links.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"NOMA.lnk"),Path.Combine(target,"NOMA.exe"));
        int lastCopy = -1;
        report(75,"Mise en place du programme…");
        InstallSupport.ReplaceFiles(target,stage,files,()=>{
            foreach (string relative in owned)
                if (!files.Contains(relative) && File.Exists(InstallSupport.OwnedPath(target,relative))) files.Add(relative);
            InstallSupport.Register(target,files);
            report(97,"Vérification des raccourcis…");
            var saved = new Dictionary<string,byte[]>();
            try {
                foreach (var link in links) {
                    saved.Add(link.Key, File.Exists(link.Key) ? File.ReadAllBytes(link.Key) : null);
                    InstallSupport.Shortcut(link.Key,link.Value,target);
                }
            } catch {
                foreach (var old in saved)
                    if (old.Value == null) File.Delete(old.Key); else File.WriteAllBytes(old.Key,old.Value);
                throw;
            }
        }, (count,total)=>{
            int percent = 75 + count * 21 / Math.Max(1,total);
            if (percent != lastCopy) { report(percent, "Installation · " + count + " / " + total + " fichiers"); lastCopy = percent; }
        });
        Directory.Delete(stage,true);
        report(100,"Installation terminée.");
    }

    [STAThread] static int Main(string[] args) {
        try{
            if(args.Length>0&&args[0]=="--silent"){Install(args.Length>1?args[1]:DefaultPath,args.Length<3||args[2]!="--no-shortcut");return 0;}
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new NomaSetup());return 0;
        }catch(Exception exception){if(args.Length>0&&args[0]=="--silent")Console.Error.WriteLine(exception.Message);else MessageBox.Show(exception.Message,"Installation NOMA",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
}
