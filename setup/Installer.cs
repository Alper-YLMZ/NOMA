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

[assembly: AssemblyVersion("0.8.5.0")]
[assembly: AssemblyFileVersion("0.8.5.0")]

// Standard .NET Framework installer. No native bootstrap extraction, elevation,
// service registration, driver install, shell command construction or firewall edits.
partial class NomaSetup : Form {
    static string DefaultPath {
        get { return InstallSupport.ExistingInstall() ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "NOMA"); }
    }

    string installed;
    bool working, commitStarted;
    CancellationTokenSource cancellation;

    void CancelOrClose(object sender, FormClosingEventArgs args) {
        if (!working) return;
        args.Cancel = true;
        if (commitStarted || cancellation == null) return;
        cancellation.Cancel();
        secondary.Enabled = false;
        status.Text = UiLanguage.Pick("Interruption de la préparation…", "Stopping preparation…");
    }

    void Browse(object sender, EventArgs args) {
        using (var dialog = new FolderBrowserDialog()) {
            dialog.Description = UiLanguage.Pick("Choisissez le dossier dans lequel installer NOMA", "Choose where to install NOMA");
            if (dialog.ShowDialog(this) == DialogResult.OK) {
                var parent = new DirectoryInfo(dialog.SelectedPath);
                directory.Text = String.Equals(parent.Name, "NOMA", StringComparison.OrdinalIgnoreCase)
                    ? parent.FullName : Path.Combine(parent.FullName, "NOMA");
            }
        }
    }

    async void Continue(object sender, EventArgs args) {
        if (working) return;
        if (installed != null) {
            try {
                Process.Start(new ProcessStartInfo(Path.Combine(installed,"NOMA.exe")) { WorkingDirectory=installed });
                Close();
            } catch (Exception exception) {
                MessageBox.Show(this, exception.Message, UiLanguage.Pick("Ouverture de NOMA impossible", "Could not open NOMA"), MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            return;
        }
        if (page == Page.Welcome) {
            ShowPage(Page.Options);
            return;
        }

        string target;
        try {
            string path = directory.Text.Trim();
            if (String.IsNullOrWhiteSpace(path) || !Path.IsPathRooted(path) || String.IsNullOrEmpty(Path.GetPathRoot(path))
                || Path.GetPathRoot(path).Length < 3)
                throw new IOException(UiLanguage.Pick("Saisissez un chemin complet ou utilisez Parcourir.", "Enter a full path or choose Browse."));
            target = InstallSupport.Root(path);
            bool closeRunning = InstallSupport.Running(target);
            if (closeRunning && MessageBox.Show(this,
                UiLanguage.Pick("Fermer NOMA pour la mettre à jour ? Une réponse en cours sera interrompue. Vos discussions et modèles seront conservés.", "Close NOMA to install the update? This will interrupt any response in progress. Your chats and models will be kept."),
                UiLanguage.Pick("NOMA est encore ouverte", "NOMA is still running"), MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes)
                return;
            bool makeShortcut = shortcut.Checked;
            working = true;
            commitStarted = false;
            using (var source = new CancellationTokenSource()) {
                cancellation = source;
                ShowPage(Page.Installing);
                var updates = new Progress<Tuple<int,string>>(item => {
                    // Ignore delayed callbacks from an earlier attempt (including a cancelled one).
                    if (cancellation != source || source.IsCancellationRequested) return;
                    ProgressChanged(item.Item1, item.Item2);
                });
                await Task.Run(() => Install(target, makeShortcut, closeRunning, updates, source.Token, languageChanged));
            }
            installed = target;
            ShowPage(Page.Done);
        } catch (OperationCanceledException) {
            ShowPage(Page.Options, UiLanguage.Pick("Préparation annulée. Vous pouvez reprendre l’installation.", "Preparation cancelled. You can resume setup."));
        } catch (Exception exception) {
            ShowPage(Page.Options, UiLanguage.Pick("Vérifiez le dossier avant de réessayer.", "Check the folder and try again."));
            MessageBox.Show(this, exception.Message, UiLanguage.Pick("Installation interrompue", "Installation interrupted"), MessageBoxButtons.OK, MessageBoxIcon.Error);
            directory.Focus();
        } finally {
            working = false;
            cancellation = null;
        }
    }

    static void Install(string location,bool makeShortcut,bool closeRunning=false,IProgress<Tuple<int,string>> progress=null,
                        CancellationToken cancel=default(CancellationToken),bool? languageChanged=null) {
        Action<int,string> report=(percent,message)=>{if(progress!=null)progress.Report(Tuple.Create(percent,message));};
        report(0,UiLanguage.Pick("Contrôle de l’intégrité des fichiers…", "Checking file integrity…"));
        string target = InstallSupport.Root(location);
        using (var mutex = new Mutex(false, "Local\\NOMA-Setup-" + InstallSupport.Id(target))) {
            bool acquired;
            try { acquired = mutex.WaitOne(0); }
            catch (AbandonedMutexException) { acquired = true; }
            if (!acquired) throw new IOException(UiLanguage.Pick("Une installation est déjà en cours dans ce dossier.", "An installation is already in progress in this folder."));
            try { InstallLocked(target, makeShortcut, closeRunning, report, cancel, languageChanged); }
            finally { mutex.ReleaseMutex(); }
        }
    }

    static void InstallLocked(string target, bool makeShortcut, bool closeRunning,
                              Action<int,string> report, CancellationToken cancel, bool? languageChanged) {
        Directory.CreateDirectory(target);
        var files = new List<string>();
        var owned = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        string previous = Path.Combine(target, InstallSupport.ManifestName);
        if (File.Exists(previous)) {
            var old = InstallSupport.Json.Deserialize<InstallSupport.Manifest>(File.ReadAllText(previous));
            if (old == null || old.Product != "NOMA" || old.Files == null ||
                !String.Equals(old.Root, target, StringComparison.OrdinalIgnoreCase))
                throw new IOException(UiLanguage.Pick("Le manifeste de l’installation existante est invalide.", "The existing installation has an invalid manifest."));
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
                    if (actual != expected.ReadToEnd().Trim()) throw new IOException(UiLanguage.Pick("L’archive d’installation est endommagée.", "The installation archive is damaged."));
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
                            throw new IOException(UiLanguage.Pick("Un fichier extérieur à NOMA existe déjà dans le dossier choisi : ", "The folder already contains a file that does not belong to NOMA: ") + relative);
                        Directory.CreateDirectory(Path.GetDirectoryName(destination));
                        using (var input = entry.Open())
                        using (var output = new FileStream(destination,FileMode.CreateNew,FileAccess.Write))
                            input.CopyTo(output);
                        files.Add(relative);
                        done += entry.Length;
                        int percent = 5 + (int)(69 * done / Math.Max(1L,total));
                        if (percent != last) {
                            report(percent, String.Format(UiLanguage.Pick("{0:0.0} Mo sur {1:0.0} Mo décompressés", "{0:0.0} of {1:0.0} MB extracted"), done / 1048576.0, total / 1048576.0));
                            last = percent;
                        }
                    }
                }
            }
            if (!File.Exists(Path.Combine(stage,"NOMA.exe"))) throw new IOException(UiLanguage.Pick("L’exécutable NOMA est absent de l’archive.", "The archive is missing NOMA.exe."));
            cancel.ThrowIfCancellationRequested();
            InstallSupport.EnsureStopped(target,closeRunning);
            cancel.ThrowIfCancellationRequested();
        } catch { Directory.Delete(stage,true); throw; }

        string menu = InstallSupport.StartMenu(target);
        string uninstall = Path.Combine(target, "Uninstall.exe");
        string oldLink = Path.Combine(menu, UiLanguage.Pick("Uninstall NOMA.lnk", "Désinstaller NOMA.lnk"));
        var links = new Dictionary<string,string> {
            {Path.Combine(menu,"NOMA.lnk"), Path.Combine(target,"NOMA.exe")},
            {Path.Combine(menu,UiLanguage.Pick("Désinstaller NOMA.lnk", "Uninstall NOMA.lnk")), uninstall}
        };
        if (makeShortcut) links.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"NOMA.lnk"),Path.Combine(target,"NOMA.exe"));
        int lastCopy = -1;
        report(75,UiLanguage.Pick("Mise en place du programme…", "Installing NOMA…"));
        try {
            InstallSupport.ReplaceFiles(target,stage,files,()=>{
                var listed = new HashSet<string>(files, StringComparer.OrdinalIgnoreCase);
                foreach (string relative in owned)
                    if (!listed.Contains(relative) && File.Exists(InstallSupport.OwnedPath(target,relative))) files.Add(relative);
                InstallSupport.Register(target,files);
                report(97,UiLanguage.Pick("Création des raccourcis…", "Creating shortcuts…"));
                var saved = new Dictionary<string,byte[]>();
                try {
                    foreach (var link in links) {
                        saved.Add(link.Key, File.Exists(link.Key) ? File.ReadAllBytes(link.Key) : null);
                        InstallSupport.Shortcut(link.Key,link.Value,target);
                    }
                    if (String.Equals(InstallSupport.ShortcutTarget(oldLink), uninstall, StringComparison.OrdinalIgnoreCase)) {
                        saved.Add(oldLink, File.ReadAllBytes(oldLink));
                        InstallSupport.RemoveShortcut(oldLink, uninstall);
                    }
                    if (languageChanged.HasValue) InstallSupport.SaveLanguage(target, languageChanged.Value);
                } catch {
                    foreach (var old in saved)
                        if (old.Value == null) File.Delete(old.Key); else File.WriteAllBytes(old.Key,old.Value);
                    throw;
                }
            }, (count,total)=>{
                int percent = 75 + count * 21 / Math.Max(1,total);
                if (percent != lastCopy) { report(percent, "Installation · " + count + " / " + total + UiLanguage.Pick(" fichiers", " files")); lastCopy = percent; }
            }, owned);
        } catch (InstallSupport.RestoredException) {
            Directory.Delete(stage,true);
            throw;
        }
        Directory.Delete(stage,true);
        report(100,UiLanguage.Pick("Installation terminée.", "Installation complete."));
    }

    [STAThread] static int Main(string[] args) {
        try{
            if(args.Length>0&&args[0]=="--silent"){
                string path=InstallSupport.Root(args.Length>1?args[1]:DefaultPath);
                UiLanguage.Load(Path.Combine(path,"data"));
                Install(path,args.Length<3||args[2]!="--no-shortcut");
                return 0;
            }
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new NomaSetup());return 0;
        }catch(Exception exception){if(args.Length>0&&args[0]=="--silent")Console.Error.WriteLine(exception.Message);else MessageBox.Show(exception.Message,UiLanguage.Pick("Installation NOMA", "NOMA Setup"),MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
}
