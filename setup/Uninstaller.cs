using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyVersion("0.6.0.0")]
[assembly: AssemblyFileVersion("0.6.0.0")]

internal static class NomaUninstaller {
    static void Remove(string root, bool purge) {
        root = InstallSupport.Root(root);
        string manifestPath = Path.Combine(root, InstallSupport.ManifestName);
        var manifest = InstallSupport.Json.Deserialize<InstallSupport.Manifest>(File.ReadAllText(manifestPath));
        if (manifest.Product != "NOMA" || !String.Equals(manifest.Root, root, StringComparison.OrdinalIgnoreCase)
            || manifest.Files == null || !manifest.Files.Contains("NOMA.exe") || !manifest.Files.Contains("Uninstall.exe"))
            throw new Exception("Le manifeste de cette installation NOMA est invalide.");
        // Validate the program's manifest before removing its owned files.
        var files = manifest.Files.Select(file => InstallSupport.OwnedPath(root, file)).ToArray();
        if (InstallSupport.Running(root)) throw new Exception("NOMA doit être fermée avant la désinstallation.");
        if (purge) InstallSupport.RemoveData(root);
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

    static bool ConfirmRemoval(string root, out bool purge) {
        purge = false;
        using (var dialog = new Form {
            Text = "Désinstaller NOMA", Font = new Font("Century Gothic", 10.5f),
            AutoScaleMode = AutoScaleMode.Font, StartPosition = FormStartPosition.CenterScreen,
            FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false,
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink
        })
        using (var layout = new TableLayoutPanel {
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(24),
            ColumnCount = 1, Dock = DockStyle.Fill
        }) {
            var title = new Label { Text = "Que garder sur cet ordinateur ?", AutoSize = true, Font = new Font(dialog.Font.FontFamily, 15, FontStyle.Bold) };
            var keep = new RadioButton { Text = "Garder les données pour une réinstallation", AutoSize = true, Checked = true };
            var erase = new RadioButton { Text = "Supprimer aussi toutes les données NOMA", AutoSize = true };
            var buttons = new FlowLayoutPanel { AutoSize = true, Anchor = AnchorStyles.Right, WrapContents = false, Margin = new Padding(0, 14, 0, 0) };
            var cancel = new Button { Text = "Annuler", AutoSize = true, DialogResult = DialogResult.Cancel };
            var confirm = new Button { Text = "Désinstaller", AutoSize = true, DialogResult = DialogResult.OK };
            buttons.Controls.Add(cancel);
            buttons.Controls.Add(confirm);
            layout.Controls.Add(title);
            layout.Controls.Add(new Label {
                Text = "Les discussions, projets Studio, réglages et modèles sont stockés dans le dossier de données de NOMA.",
                AutoSize = true, MaximumSize = new Size(420, 0), Margin = new Padding(3, 10, 3, 16)
            });
            layout.Controls.Add(keep);
            layout.Controls.Add(erase);
            layout.Controls.Add(buttons);
            dialog.Controls.Add(layout);
            dialog.AcceptButton = confirm;
            dialog.CancelButton = cancel;
            if (dialog.ShowDialog() != DialogResult.OK) return false;
            purge = erase.Checked;
        }
        return !purge || MessageBox.Show(
            "Supprimer définitivement les discussions, projets Studio, réglages et modèles ?\n\n"
            + Path.Combine(root, "data"), "Confirmer la suppression des données", MessageBoxButtons.YesNo,
            MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes;
    }

    [STAThread] static int Main(string[] args) {
        bool cleanup = args.Length == 4 && args[0] == "--cleanup";
        bool silent = args.Contains("--silent") || (cleanup && args[3].StartsWith("silent-", StringComparison.Ordinal));
        try {
            if (cleanup) {
                if (!new[] { "silent-keep", "silent-purge", "interactive-keep", "interactive-purge" }.Contains(args[3]))
                    throw new Exception("Option de désinstallation inconnue.");
                bool purgeData = args[3].EndsWith("-purge", StringComparison.Ordinal);
                int parentId = Int32.Parse(args[2]);
                try {
                    using (var parent = Process.GetProcessById(parentId))
                        if (!parent.WaitForExit(10000)) throw new Exception("La désinstallation n’a pas pu démarrer.");
                }
                catch (ArgumentException) { }
                Remove(args[1], purgeData);
                if (!silent)
                    MessageBox.Show("NOMA a été désinstallée.\n\n" + (purgeData ? "Les données NOMA ont été supprimées."
                        : "Vos données sont conservées dans :\n" + Path.Combine(args[1], "data")),
                        "NOMA", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return 0;
            }
            string root = InstallSupport.Root(AppDomain.CurrentDomain.BaseDirectory);
            bool purge = silent && args.Contains("--purge-data");
            if (!silent) {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                if (!ConfirmRemoval(root, out purge)) return 0;
            }
            InstallSupport.EnsureStopped(root, !silent);
            // Run a copy from Temp so Windows can remove the installed uninstaller too.
            string helper = Path.Combine(Path.GetTempPath(), "NOMA-uninstall-" + Guid.NewGuid().ToString("N") + ".exe");
            File.Copy(Assembly.GetExecutingAssembly().Location, helper);
            var start = new ProcessStartInfo(helper,
                "--cleanup " + InstallSupport.Quote(root) + " " + Process.GetCurrentProcess().Id + " "
                + (silent ? "silent-" : "interactive-") + (purge ? "purge" : "keep")) {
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
