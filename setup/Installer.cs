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

[assembly: AssemblyVersion("0.8.3.0")]
[assembly: AssemblyFileVersion("0.8.3.0")]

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
        status.Text = "Interruption de la préparation…";
    }

    void Browse(object sender, EventArgs args) {
        using (var dialog = new FolderBrowserDialog()) {
            dialog.Description = "Choisissez le dossier dans lequel installer NOMA";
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
                MessageBox.Show(this, exception.Message, "Ouverture de NOMA impossible", MessageBoxButtons.OK, MessageBoxIcon.Error);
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
                throw new IOException("Saisissez un chemin complet ou utilisez Parcourir.");
            target = InstallSupport.Root(path);
            bool closeRunning = InstallSupport.Running(target);
            if (closeRunning && MessageBox.Show(this,
                "Fermer NOMA pour la mettre à jour ? Une réponse en cours sera interrompue. Vos discussions et modèles seront conservés.",
                "NOMA est encore ouverte", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes)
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
                await Task.Run(() => Install(target, makeShortcut, closeRunning, updates, source.Token));
            }
            installed = target;
            ShowPage(Page.Done);
        } catch (OperationCanceledException) {
            ShowPage(Page.Options, "Préparation annulée. Vous pouvez reprendre l’installation.");
        } catch (Exception exception) {
            ShowPage(Page.Options, "Vérifiez le dossier avant de réessayer.");
            MessageBox.Show(this, exception.Message, "Installation interrompue", MessageBoxButtons.OK, MessageBoxIcon.Error);
            directory.Focus();
        } finally {
            working = false;
            cancellation = null;
        }
    }

    static void Install(string location,bool makeShortcut,bool closeRunning=false,IProgress<Tuple<int,string>> progress=null,CancellationToken cancel=default(CancellationToken)) {
        Action<int,string> report=(percent,message)=>{if(progress!=null)progress.Report(Tuple.Create(percent,message));};
        report(0,"Contrôle de l’intégrité des fichiers…");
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
                        if (percent != last) {
                            report(percent, String.Format("{0:0.0} Mo sur {1:0.0} Mo décompressés", done / 1048576.0, total / 1048576.0));
                            last = percent;
                        }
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
        try {
            InstallSupport.ReplaceFiles(target,stage,files,()=>{
                var listed = new HashSet<string>(files, StringComparer.OrdinalIgnoreCase);
                foreach (string relative in owned)
                    if (!listed.Contains(relative) && File.Exists(InstallSupport.OwnedPath(target,relative))) files.Add(relative);
                InstallSupport.Register(target,files);
                report(97,"Création des raccourcis…");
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
            }, owned);
        } catch (InstallSupport.RestoredException) {
            Directory.Delete(stage,true);
            throw;
        }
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
