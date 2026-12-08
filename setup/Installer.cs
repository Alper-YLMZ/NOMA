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

[assembly: AssemblyVersion("0.4.1.0")]
[assembly: AssemblyFileVersion("0.4.1.0")]

// Standard .NET Framework installer. No native bootstrap extraction, elevation,
// service registration, driver install, shell command construction or firewall edits.
class NomaSetup : Form {
    TextBox directory;
    CheckBox shortcut;
    Button install;
    Label status;
    ProgressBar progress;
    string installed;
    static string DefaultPath { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","NOMA"); } }

    NomaSetup() {
        Text="Installer NOMA · 0.4.1"; ClientSize=new Size(610,480); FormBorderStyle=FormBorderStyle.FixedDialog;
        MaximizeBox=false; StartPosition=FormStartPosition.CenterScreen; BackColor=Color.FromArgb(247,246,242);
        Font=new Font("Century Gothic",10); Padding=new Padding(36);
        AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var title=new Label{Text="N O M A",Font=new Font("Century Gothic",26,FontStyle.Bold),ForeColor=Color.FromArgb(40,88,76),AutoSize=true,Location=new Point(35,28)};
        Controls.Add(title);
        Controls.Add(new Label{Text="Votre IA. Votre ordinateur.",Font=new Font("Century Gothic",17),AutoSize=true,Location=new Point(35,91)});
        Controls.Add(new Label{Text="Une installation locale, sans compte.\nVous choisirez votre ambiance, puis NOMA préparera\nles modèles adaptés à cet ordinateur.",AutoSize=true,ForeColor=Color.FromArgb(110,120,100),Location=new Point(36,143)});
        Controls.Add(new Label{Text="Dossier d’installation",AutoSize=true,Location=new Point(36,225)});
        directory=new TextBox{Text=DefaultPath,Location=new Point(36,254),Width=437};Controls.Add(directory);
        var browse=new Button{Text="Choisir…",Location=new Point(482,251),Size=new Size(91,30)};
        browse.Click+=(s,e)=>{using(var dialog=new FolderBrowserDialog()){dialog.Description="Choisissez le dossier parent de NOMA";if(dialog.ShowDialog()==DialogResult.OK)directory.Text=Path.Combine(dialog.SelectedPath,"NOMA");}};Controls.Add(browse);
        shortcut=new CheckBox{Text="Créer un raccourci sur le Bureau",Checked=true,AutoSize=true,Location=new Point(36,302)};Controls.Add(shortcut);
        status=new Label{Text="Seuls les modèles utiles seront téléchargés pendant le benchmark.\nAucun pilote ni service Windows n’est installé.",ForeColor=Color.FromArgb(120,130,110),AutoSize=false,Size=new Size(535,48),Location=new Point(36,342)};Controls.Add(status);
        progress=new ProgressBar{Location=new Point(36,395),Width=535,Height=6,Style=ProgressBarStyle.Marquee,Visible=false};Controls.Add(progress);
        install=new Button{Text="Installer NOMA",BackColor=Color.FromArgb(40,88,76),ForeColor=Color.White,FlatStyle=FlatStyle.Flat,Size=new Size(168,42),Location=new Point(405,418)};
        install.Click+=async(s,e)=>{
            if(installed!=null){Process.Start(new ProcessStartInfo(Path.Combine(installed,"NOMA.exe")){WorkingDirectory=installed});Close();return;}
            install.Enabled=false;directory.Enabled=false;progress.Visible=true;status.Text="Installation des fichiers de NOMA…";
            string path=directory.Text;bool makeShortcut=shortcut.Checked;
            try{
                string target=InstallSupport.Root(path);
                bool closeRunning=InstallSupport.Running(target);
                if(closeRunning && MessageBox.Show(this,"NOMA fonctionne encore en arrière-plan.\n\nLa fermer pour mettre à jour l’application ? Une réponse en cours sera interrompue ; vos discussions et modèles seront conservés.","Mettre à jour NOMA",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
                await Task.Run(()=>Install(target,makeShortcut,closeRunning));installed=target;status.Text="NOMA est prête et apparaît dans les applications Windows.\nVos données existantes sont conservées.";install.Text="Ouvrir NOMA";
            }
            catch(Exception exception){MessageBox.Show(this,exception.Message,"Installation interrompue",MessageBoxButtons.OK,MessageBoxIcon.Error);directory.Enabled=true;}
            finally{install.Enabled=true;progress.Visible=false;}
        };Controls.Add(install);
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
