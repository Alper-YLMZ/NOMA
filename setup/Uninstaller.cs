using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyVersion("0.8.5.0")]
[assembly: AssemblyFileVersion("0.8.5.0")]

internal static class NomaUninstaller {
    static void Remove(string root, bool purge) {
        root = InstallSupport.Root(root);
        string manifestPath = Path.Combine(root, InstallSupport.ManifestName);
        var manifest = InstallSupport.Json.Deserialize<InstallSupport.Manifest>(File.ReadAllText(manifestPath));
        if (manifest.Product != "NOMA" || !String.Equals(manifest.Root, root, StringComparison.OrdinalIgnoreCase)
            || manifest.Files == null || !manifest.Files.Contains("NOMA.exe") || !manifest.Files.Contains("Uninstall.exe"))
            throw new Exception(UiLanguage.Pick("Le manifeste de cette installation NOMA est invalide.", "This NOMA installation has an invalid manifest."));
        // Validate the program's manifest before removing its owned files.
        var files = manifest.Files.Select(file => InstallSupport.OwnedPath(root, file)).ToArray();
        if (InstallSupport.Running(root)) throw new Exception(UiLanguage.Pick("NOMA doit être fermée avant la désinstallation.", "Close NOMA before uninstalling."));
        if (purge) InstallSupport.RemoveData(root);
        foreach (string file in files.Where(file => file != manifestPath))
            if (File.Exists(file)) File.Delete(file);
        InstallSupport.RemoveShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "NOMA.lnk"), Path.Combine(root, "NOMA.exe"));
        string menu = InstallSupport.StartMenu(root);
        InstallSupport.RemoveShortcut(Path.Combine(menu, "NOMA.lnk"), Path.Combine(root, "NOMA.exe"));
        InstallSupport.RemoveShortcut(Path.Combine(menu, "Désinstaller NOMA.lnk"), Path.Combine(root, "Uninstall.exe"));
        InstallSupport.RemoveShortcut(Path.Combine(menu, "Uninstall NOMA.lnk"), Path.Combine(root, "Uninstall.exe"));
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
            Text = UiLanguage.Pick("Désinstaller NOMA", "Uninstall NOMA"), Font = new Font("Century Gothic", 10.5f),
            AutoScaleMode = AutoScaleMode.Font, StartPosition = FormStartPosition.CenterScreen,
            FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false,
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink
        })
        using (var layout = new TableLayoutPanel {
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(24),
            ColumnCount = 1, Dock = DockStyle.Fill
        }) {
            var title = new Label { Text = UiLanguage.Pick("Que garder sur cet ordinateur ?", "What would you like to keep on this PC?"), AutoSize = true, Font = new Font(dialog.Font.FontFamily, 15, FontStyle.Bold) };
            var keep = new RadioButton { Text = UiLanguage.Pick("Garder les données pour une réinstallation", "Keep my data for a future installation"), AutoSize = true, Checked = true };
            var erase = new RadioButton { Text = UiLanguage.Pick("Supprimer aussi toutes les données NOMA", "Also delete all NOMA data"), AutoSize = true };
            var buttons = new FlowLayoutPanel { AutoSize = true, Anchor = AnchorStyles.Right, WrapContents = false, Margin = new Padding(0, 14, 0, 0) };
            var cancel = new Button { Text = UiLanguage.Pick("Annuler", "Cancel"), AutoSize = true, DialogResult = DialogResult.Cancel };
            var confirm = new Button { Text = UiLanguage.Pick("Désinstaller", "Uninstall"), AutoSize = true, DialogResult = DialogResult.OK };
            buttons.Controls.Add(cancel);
            buttons.Controls.Add(confirm);
            layout.Controls.Add(title);
            layout.Controls.Add(new Label {
                Text = UiLanguage.Pick("Les discussions, projets Studio, réglages et modèles sont stockés dans le dossier de données de NOMA.", "Your chats, Studio projects, settings and models are stored in the NOMA data folder."),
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
            UiLanguage.Pick("Supprimer définitivement les discussions, projets Studio, réglages et modèles ?\n\n", "Permanently delete all chats, Studio projects, settings and models?\n\n")
            + Path.Combine(root, "data"), UiLanguage.Pick("Confirmer la suppression des données", "Confirm data deletion"), MessageBoxButtons.YesNo,
            MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes;
    }

    [STAThread] static int Main(string[] args) {
        bool cleanup = args.Length == 4 && args[0] == "--cleanup";
        bool silent = args.Contains("--silent") || (cleanup && args[3].StartsWith("silent-", StringComparison.Ordinal));
        try {
            if (cleanup) {
                UiLanguage.Load(Path.Combine(InstallSupport.Root(args[1]), "data"));
                if (!new[] { "silent-keep", "silent-purge", "interactive-keep", "interactive-purge" }.Contains(args[3]))
                    throw new Exception(UiLanguage.Pick("Option de désinstallation inconnue.", "Unknown uninstall option."));
                bool purgeData = args[3].EndsWith("-purge", StringComparison.Ordinal);
                int parentId = Int32.Parse(args[2]);
                try {
                    using (var parent = Process.GetProcessById(parentId))
                        if (!parent.WaitForExit(10000)) throw new Exception(UiLanguage.Pick("La désinstallation n’a pas pu démarrer.", "The uninstaller could not start."));
                }
                catch (ArgumentException) { }
                Remove(args[1], purgeData);
                if (!silent)
                    MessageBox.Show(UiLanguage.Pick("NOMA a été désinstallée.\n\n", "NOMA has been uninstalled.\n\n") + (purgeData ? UiLanguage.Pick("Les données NOMA ont été supprimées.", "Your NOMA data has been deleted.")
                        : UiLanguage.Pick("Vos données sont conservées dans :\n", "Your data has been kept in:\n") + Path.Combine(args[1], "data")),
                        "NOMA", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return 0;
            }
            string root = InstallSupport.Root(AppDomain.CurrentDomain.BaseDirectory);
            UiLanguage.Load(Path.Combine(root, "data"));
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
            if (!silent) MessageBox.Show(exception.Message, UiLanguage.Pick("Désinstallation NOMA", "Uninstall NOMA"), MessageBoxButtons.OK, MessageBoxIcon.Error);
            else Console.Error.WriteLine(exception.Message);
            return 1;
        }
    }
}
