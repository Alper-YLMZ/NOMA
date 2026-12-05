using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyVersion("0.3.1.0")]
[assembly: AssemblyFileVersion("0.3.1.0")]

internal static class NomaUninstaller {
    static void Remove(string root) {
        root = InstallSupport.Root(root);
        string manifestPath = Path.Combine(root, InstallSupport.ManifestName);
        var manifest = InstallSupport.Json.Deserialize<InstallSupport.Manifest>(File.ReadAllText(manifestPath));
        if (manifest.Product != "NOMA" || !String.Equals(manifest.Root, root, StringComparison.OrdinalIgnoreCase)
            || manifest.Files == null || !manifest.Files.Contains("NOMA.exe") || !manifest.Files.Contains("Uninstall.exe"))
            throw new Exception("Le manifeste de cette installation NOMA est invalide.");
        // Validate every path before deleting any file. Keep unknown files and all data/.
        var files = manifest.Files.Select(file => InstallSupport.OwnedPath(root, file)).ToArray();
        if (InstallSupport.Running(root)) throw new Exception("NOMA doit être fermée avant la désinstallation.");
        foreach (string file in files.Where(file => file != manifestPath))
            if (File.Exists(file)) File.Delete(file);
        InstallSupport.RemoveShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "NOMA.lnk"), Path.Combine(root, "NOMA.exe"));
        string menu = InstallSupport.StartMenu(root);
        InstallSupport.RemoveShortcut(Path.Combine(menu, "NOMA.lnk"), Path.Combine(root, "NOMA.exe"));
        InstallSupport.RemoveShortcut(Path.Combine(menu, "Désinstaller NOMA.lnk"), Path.Combine(root, "Uninstall.exe"));
        if (Directory.Exists(menu) && !Directory.EnumerateFileSystemEntries(menu).Any()) Directory.Delete(menu);
        // Remove only empty parents of listed files, never recursively delete a folder.
        foreach (string file in files) {
            string directory = Path.GetDirectoryName(file);
            while (directory.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase)
                && Directory.Exists(directory) && !Directory.EnumerateFileSystemEntries(directory).Any()) {
                Directory.Delete(directory);
                directory = Path.GetDirectoryName(directory);
            }
        }
        File.Delete(manifestPath);
        Registry.CurrentUser.DeleteSubKeyTree(InstallSupport.RegistryPath(root), false);
        if (!Directory.EnumerateFileSystemEntries(root).Any()) Directory.Delete(root);
    }

    [STAThread] static int Main(string[] args) {
        bool silent = args.Contains("--silent") || (args.Length == 4 && args[3] == "silent");
        try {
            if (args.Length == 4 && args[0] == "--cleanup") {
                int parentId = Int32.Parse(args[2]);
                try { using (var parent = Process.GetProcessById(parentId)) parent.WaitForExit(10000); }
                catch (ArgumentException) { }
                Remove(args[1]);
                if (args[3] != "silent")
                    MessageBox.Show("NOMA a été désinstallée.\n\nVos discussions, réglages et modèles sont conservés dans :\n" + Path.Combine(args[1], "data"),
                        "NOMA", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return 0;
            }
            string root = InstallSupport.Root(AppDomain.CurrentDomain.BaseDirectory);
            if (!silent && MessageBox.Show("Désinstaller NOMA de cet ordinateur ?\n\nNOMA sera fermée ; une réponse en cours sera interrompue.\nVos discussions, réglages et modèles seront conservés.",
                "Désinstaller NOMA", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 0;
            InstallSupport.EnsureStopped(root, !silent);
            // Run a copy from Temp so Windows can remove the installed uninstaller too.
            string helper = Path.Combine(Path.GetTempPath(), "NOMA-uninstall-" + Guid.NewGuid().ToString("N") + ".exe");
            File.Copy(Assembly.GetExecutingAssembly().Location, helper);
            var start = new ProcessStartInfo(helper,
                "--cleanup " + InstallSupport.Quote(root) + " " + Process.GetCurrentProcess().Id + " " + (silent ? "silent" : "interactive")) {
                UseShellExecute = false, CreateNoWindow = true
            };
            Process.Start(start);
            return 0;
        } catch (Exception exception) {
            if (!silent) MessageBox.Show(exception.Message, "Désinstallation NOMA", MessageBoxButtons.OK, MessageBoxIcon.Error);
            else Console.Error.WriteLine(exception.Message);
            return 1;
        }
    }
}
