using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Collections.Generic;

[assembly: AssemblyVersion("0.5.0.0")]
[assembly: AssemblyFileVersion("0.5.0.0")]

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
        ClientSize = new Size(620, 480);
        MinimumSize = new Size(360, 300);
        BackColor = Color.FromArgb(249, 246, 252);
        ForeColor = ink;
        Font = new Font("Century Gothic", 11);
        AutoScaleMode = AutoScaleMode.Font;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);

        var layout = new TableLayoutPanel {
            Dock = DockStyle.Fill, AutoScroll = true, Padding = new Padding(28, 22, 28, 22), ColumnCount = 1
        };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        var title = new Label { Text = "NOMA", Font = new Font(Font.FontFamily, 26, FontStyle.Bold), ForeColor = iris, AutoSize = true };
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
        progress = new ProgressBar { Dock = DockStyle.Top, Height = 8, Style = ProgressBarStyle.Marquee, Visible = false };
        install = new Button {
            Text = "Installer NOMA", BackColor = iris, ForeColor = Color.White, FlatStyle = FlatStyle.Flat,
            AutoSize = true, Padding = new Padding(17, 7, 17, 7), Anchor = AnchorStyles.Right,
            Margin = new Padding(0, 18, 3, 0), UseVisualStyleBackColor = false
        };
        install.FlatAppearance.BorderSize = 0;
        foreach (Control row in new Control[] {
            title, headline, introduction,
            new Label { Text = "Dossier d’installation", AutoSize = true },
            location, shortcut, status, progress, install
        }) layout.Controls.Add(row);
        Controls.Add(layout);
        AcceptButton = install;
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
            install.Enabled=false;directory.Enabled=false;browse.Enabled=false;shortcut.Enabled=false;
            progress.Visible=true;status.Text="Installation des fichiers de NOMA…";
            string path=directory.Text;bool makeShortcut=shortcut.Checked;
            try{
                string target=InstallSupport.Root(path);
                bool closeRunning=InstallSupport.Running(target);
                if(closeRunning && MessageBox.Show(this,"NOMA fonctionne encore en arrière-plan.\n\nLa fermer pour mettre à jour l’application ? Une réponse en cours sera interrompue ; vos discussions et modèles seront conservés.","Mettre à jour NOMA",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
                await Task.Run(()=>Install(target,makeShortcut,closeRunning));installed=target;status.Text="NOMA est prête et apparaît dans les applications Windows.\nVos données existantes sont conservées.";install.Text="Ouvrir NOMA";
            }
            catch(Exception exception){MessageBox.Show(this,exception.Message,"Installation interrompue",MessageBoxButtons.OK,MessageBoxIcon.Error);status.Text="Vérifiez le dossier puis relancez l’installation.";}
            finally{
                install.Enabled=true;progress.Visible=false;
                directory.Enabled=browse.Enabled=shortcut.Enabled=installed==null;
                if(installed==null && status.Text=="Installation des fichiers de NOMA…")status.Text="Choisissez le dossier d’installation.";
            }
        };
    }

    static void Install(string location,bool makeShortcut,bool closeRunning=false) {
        string target=InstallSupport.Root(location);
        Directory.CreateDirectory(target);
        InstallSupport.EnsureStopped(target,closeRunning);
        var files=new List<string>();
        string stage=Path.Combine(Path.GetDirectoryName(target),".noma-setup-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var assembly=Assembly.GetExecutingAssembly();
        using(var payload=assembly.GetManifestResourceStream("NomaPayload"))
        using(var expectedReader=new StreamReader(assembly.GetManifestResourceStream("NomaPayloadHash"))) {
            string expected=expectedReader.ReadToEnd().Trim();
            using(var sha=SHA256.Create()){string actual=BitConverter.ToString(sha.ComputeHash(payload)).Replace("-","").ToLowerInvariant();if(actual!=expected)throw new Exception("L’archive d’installation est endommagée.");}
            payload.Position=0;
            using(var archive=new ZipArchive(payload,ZipArchiveMode.Read)) {
                foreach(var entry in archive.Entries){
                    string relative=entry.FullName.Replace('/','\\');if(relative.StartsWith("NOMA\\",StringComparison.Ordinal))relative=relative.Substring(5);if(relative.Length==0)continue;
                    InstallSupport.OwnedPath(target,relative);
                    string destination=InstallSupport.OwnedPath(stage,relative);
                    if(entry.Name.Length==0){Directory.CreateDirectory(destination);continue;}
                    Directory.CreateDirectory(Path.GetDirectoryName(destination));
                    using(var input=entry.Open())using(var output=new FileStream(destination,FileMode.Create,FileAccess.Write)){input.CopyTo(output);}
                    files.Add(relative);
                }
            }
        }
        if(!File.Exists(Path.Combine(stage,"NOMA.exe")))throw new Exception("L’exécutable NOMA est absent de l’archive.");
        string executable=Path.Combine(target,"NOMA.exe");
        InstallSupport.ReplaceFiles(target,stage,files,()=>{
        // Keep ownership of obsolete program files until a future cleanup, so the
        // uninstaller can remove them without touching unknown files.
        string previous=Path.Combine(target,InstallSupport.ManifestName);
        if(File.Exists(previous)) {
            var old=InstallSupport.Json.Deserialize<InstallSupport.Manifest>(File.ReadAllText(previous));
            if(old.Product!="NOMA"||!String.Equals(old.Root,target,StringComparison.OrdinalIgnoreCase))throw new Exception("Manifeste de mise à jour invalide.");
            foreach(string relative in old.Files)if(relative!=InstallSupport.ManifestName && !files.Contains(relative) && File.Exists(InstallSupport.OwnedPath(target,relative)))files.Add(relative);
        }
        InstallSupport.Register(target,files);
        });
        string menu=InstallSupport.StartMenu(target);
        InstallSupport.Shortcut(Path.Combine(menu,"NOMA.lnk"),executable,target);
        InstallSupport.Shortcut(Path.Combine(menu,"Désinstaller NOMA.lnk"),Path.Combine(target,"Uninstall.exe"),target);
        if(makeShortcut)InstallSupport.Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"NOMA.lnk"),executable,target);
        // Every path in this random staging tree was validated before extraction.
        // On failed restoration the method throws before reaching this cleanup.
        Directory.Delete(stage,true);
    }

    [STAThread] static int Main(string[] args) {
        try{
            if(args.Length>0&&args[0]=="--silent"){Install(args.Length>1?args[1]:DefaultPath,args.Length<3||args[2]!="--no-shortcut");return 0;}
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new NomaSetup());return 0;
        }catch(Exception exception){if(args.Length>0&&args[0]=="--silent")Console.Error.WriteLine(exception.Message);else MessageBox.Show(exception.Message,"Installation NOMA",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
}
