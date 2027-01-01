using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32;

// Shared by the setup and uninstaller. All registrations are per Windows user.
internal static class InstallSupport {
    internal const string Version = "0.8.5";
    internal const string ManifestName = "install-manifest.json";
    const uint ShellItemUpdated = 0x00002000;
    const uint ShellUnicodePath = 0x0005;
    internal static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    internal sealed class Manifest {
        public Manifest() { }
        public string Product { get; set; }
        public string Root { get; set; }
        public string[] Files { get; set; }
    }

    internal static string Root(string location) {
        string root = Path.GetFullPath(location).TrimEnd(Path.DirectorySeparatorChar);
        if (root.Length < 8 || root.Equals(Path.GetPathRoot(root).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase)
            || new DirectoryInfo(root).Name.Equals("Windows", StringComparison.OrdinalIgnoreCase))
            throw new Exception(UiLanguage.Pick("Choisissez un sous-dossier dédié à NOMA.", "Choose a dedicated subfolder for NOMA."));
        CheckLinks(root);
        return root;
    }

    // Never follow directory junctions or symlinks while writing/removing app files.
    static void CheckLinks(string path) {
        for (string part = path; !String.IsNullOrEmpty(part); part = Path.GetDirectoryName(part)) {
            if ((Directory.Exists(part) || File.Exists(part))
                && (File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0)
                throw new Exception(UiLanguage.Pick("Ce chemin contient un lien de fichiers. Choisissez un dossier direct.", "This path contains a symbolic link or junction. Choose a direct path."));
        }
    }

    internal static string OwnedPath(string root, string relative) {
        if (Path.IsPathRooted(relative)) throw new Exception(UiLanguage.Pick("Chemin de fichier interdit.", "This file path is not allowed."));
        string path = Path.GetFullPath(Path.Combine(root, relative));
        if (!path.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase))
            throw new Exception(UiLanguage.Pick("Chemin de fichier hors de l’installation.", "This file is outside the installation folder."));
        if (path.StartsWith(Path.Combine(root, "data") + "\\", StringComparison.OrdinalIgnoreCase)
            || path.Equals(Path.Combine(root, "data"), StringComparison.OrdinalIgnoreCase))
            throw new Exception(UiLanguage.Pick("Les données personnelles ne font pas partie des fichiers du programme.", "Personal data cannot be included in the program files."));
        CheckLinks(path);
        return path;
    }

    // The preference is not part of the payload. This runs as the final step
    // of a successful interactive install, never while browsing or cancelling.
    // Replacing a complete file avoids truncating an existing setting in-place.
    internal static void SaveLanguage(string root, bool explicitlySelected) {
        string data = Path.Combine(Root(root), "data");
        string file = Path.Combine(data, UiLanguage.FileName);
        CheckLinks(file);
        if (!explicitlySelected && (UiLanguage.Choice == "system" || File.Exists(file))) return;
        Directory.CreateDirectory(data);
        CheckLinks(data);
        string temp = Path.Combine(data, ".ui-language-" + Guid.NewGuid().ToString("N") + ".tmp");
        byte[] content = Encoding.ASCII.GetBytes(UiLanguage.Choice);
        bool created = false;
        try {
            using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                created = true;
                stream.Write(content, 0, content.Length);
            }
            CheckLinks(file);
            if (File.Exists(file)) File.Replace(temp, file, null);
            else File.Move(temp, file);
            created = false;
        } finally {
            if (created) File.Delete(temp);
        }
    }

    internal static void RemoveData(string root) {
        string folder = Path.Combine(Root(root), "data");
        CheckLinks(folder);
        if (!Directory.Exists(folder)) return;

        var directories = new List<string> { folder };
        var files = new List<string>();
        for (int i = 0; i < directories.Count; i++) {
            foreach (string entry in Directory.EnumerateFileSystemEntries(directories[i])) {
                CheckLinks(entry);
                if ((File.GetAttributes(entry) & FileAttributes.Directory) != 0)
                    directories.Add(entry);
                else
                    files.Add(entry);
            }
        }
        foreach (string file in files) {
            CheckLinks(file);
            File.Delete(file);
        }
        for (int i = directories.Count - 1; i >= 0; i--) {
            CheckLinks(directories[i]);
            Directory.Delete(directories[i], false);
        }
    }

    internal static string Id(string root) {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(root.ToUpperInvariant())))
                .Replace("-", "").Substring(0, 16);
    }

    internal static string RegistryPath(string root) {
        return @"Software\Microsoft\Windows\CurrentVersion\Uninstall\NOMA_" + Id(root);
    }

    internal static string ExistingInstall() {
        string preferred = null;
        DateTime newest = DateTime.MinValue;
        using (var uninstall = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall")) {
            if (uninstall == null) return null;
            foreach (string key in uninstall.GetSubKeyNames()) {
                if (!key.StartsWith("NOMA_", StringComparison.OrdinalIgnoreCase)) continue;
                try {
                    using (var entry = uninstall.OpenSubKey(key)) {
                        string root = Root((string)entry.GetValue("InstallLocation"));
                        if (!RegistryPath(root).EndsWith("\\" + key, StringComparison.OrdinalIgnoreCase)) continue;
                        string manifestPath = OwnedPath(root, ManifestName);
                        var manifest = Json.Deserialize<Manifest>(File.ReadAllText(manifestPath));
                        if (manifest == null || manifest.Product != "NOMA"
                            || !String.Equals(root, manifest.Root, StringComparison.OrdinalIgnoreCase)
                            || !File.Exists(OwnedPath(root, "NOMA.exe"))) continue;
                        DateTime updated = File.GetLastWriteTimeUtc(manifestPath);
                        if (updated > newest) {
                            preferred = root;
                            newest = updated;
                        }
                    }
                } catch (Exception) {
                    // A stale registration is never an update destination.
                }
            }
        }
        return preferred;
    }

    internal static string Quote(string value) {
        // All callers pass filesystem paths, which cannot contain double quotes.
        return "\"" + value.TrimEnd('\\') + "\"";
    }

    internal static bool Running(string root) {
        string path = Path.Combine(root, "data", "instance.lock");
        if (!File.Exists(path)) return false;
        try {
            using (var handle = new FileStream(path, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite)) {
                handle.Lock(0, 1);
                handle.Unlock(0, 1);
            }
            return false;
        } catch (IOException) { return true; }
    }

    internal static void EnsureStopped(string root, bool closeRunning) {
        if (!Running(root)) return;
        if (!closeRunning)
            throw new Exception(UiLanguage.Pick("NOMA fonctionne encore en arrière-plan. Supprimer son raccourci ne la ferme pas. Relancez le setup normalement pour lui demander de fermer NOMA.", "NOMA is still running in the background. Removing a shortcut does not close it. Run the installer interactively to close NOMA."));
        try {
            var session = Json.Deserialize<Dictionary<string, object>>(
                File.ReadAllText(Path.Combine(root, "data", "session.json")));
            var url = new Uri((string)session["url"]);
            if (url.Scheme != "http" || url.Host != "127.0.0.1" || url.AbsolutePath != "/"
                || !String.IsNullOrEmpty(url.UserInfo) || !String.IsNullOrEmpty(url.Query))
                throw new Exception(UiLanguage.Pick("Adresse locale inattendue.", "Unexpected local address."));
            var cookies = new CookieContainer();
            var hello = (HttpWebRequest)WebRequest.Create(url);
            hello.Proxy = null;
            hello.AllowAutoRedirect = false;
            hello.CookieContainer = cookies;
            hello.Timeout = 3000;
            using (var response = hello.GetResponse())
            using (var stream = response.GetResponseStream()) { stream.CopyTo(Stream.Null); }
            var quit = (HttpWebRequest)WebRequest.Create(new Uri(url, "api/quit"));
            quit.Proxy = null;
            quit.AllowAutoRedirect = false;
            quit.CookieContainer = cookies;
            quit.Method = "POST";
            quit.ContentType = "application/json";
            quit.Headers["X-Noma-Client"] = "1";
            quit.Timeout = 3000;
            quit.ContentLength = 2;
            using (var stream = quit.GetRequestStream()) {
                byte[] body = Encoding.UTF8.GetBytes("{}");
                stream.Write(body, 0, body.Length);
            }
            using (var response = quit.GetResponse()) { }
            for (int attempt = 0; attempt < 80 && Running(root); attempt++) Thread.Sleep(100);
            // The .NET launcher exits just after Python releases its instance lock.
            Thread.Sleep(400);
        } catch (Exception exception) {
            throw new Exception(UiLanguage.Pick("Impossible de fermer NOMA proprement. Ouvrez NOMA puis Réglages > Quitter NOMA, et réessayez.\n\n", "Unable to close NOMA safely. Open NOMA, choose Settings > Quit NOMA, then try again.\n\n") + exception.Message);
        }
        if (Running(root)) throw new Exception(UiLanguage.Pick("NOMA est encore en cours de fermeture. Réessayez dans quelques secondes.", "NOMA is still closing. Try again in a few seconds."));
    }

    internal static string StartMenu(string root) {
        string standard = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "NOMA");
        string name = root.Equals(standard, StringComparison.OrdinalIgnoreCase) ? "NOMA" : "NOMA " + Id(root);
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), name);
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern void SHChangeNotify(uint eventId, uint flags, string item, IntPtr unused);

    [StructLayout(LayoutKind.Sequential)] struct PropertyKey {internal Guid format; internal uint id;}
    [StructLayout(LayoutKind.Explicit, Size=24)] struct Variant {
        [FieldOffset(0)] internal ushort type;
        [FieldOffset(8)] internal IntPtr value;
    }
    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore {
        void GetCount(out uint count); void GetAt(uint index,out PropertyKey key);
        void GetValue(ref PropertyKey key,out Variant value); void SetValue(ref PropertyKey key,ref Variant value); void Commit();
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,PreserveSig=false)]
    static extern void SHGetPropertyStoreFromParsingName(string path,IntPtr context,uint flags,ref Guid iid,[MarshalAs(UnmanagedType.Interface)] out IPropertyStore store);
    static void SetAppIdentity(string path){
        Guid iid=typeof(IPropertyStore).GUID;
        IPropertyStore store;
        SHGetPropertyStoreFromParsingName(path,IntPtr.Zero,2,ref iid,out store);
        var key=new PropertyKey{format=new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"),id=5};
        var value=new Variant{type=31,value=Marshal.StringToCoTaskMemUni("NOMA.Desktop")};
        try {store.SetValue(ref key,ref value);store.Commit();}
        finally{Marshal.FreeCoTaskMem(value.value);Marshal.FinalReleaseComObject(store);}
    }
    internal static void Shortcut(string path, string executable, string root) {
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        Type type = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(type);
        object link = type.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
        Type linkType = link.GetType();
        linkType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[] { executable });
        linkType.InvokeMember("Arguments", BindingFlags.SetProperty, null, link, new object[] { "" });
        linkType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[] { root });
        linkType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, link, new object[] { Path.Combine(root, "NOMA.exe") + ",0" });
        linkType.InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
        if (!String.Equals(ShortcutTarget(path), executable, StringComparison.OrdinalIgnoreCase))
            throw new IOException(UiLanguage.Pick("Le raccourci NOMA ne pointe pas vers l’installation choisie.", "The NOMA shortcut does not point to the selected installation."));
        if(Path.GetFileName(executable).Equals("NOMA.exe",StringComparison.OrdinalIgnoreCase))SetAppIdentity(path);
        SHChangeNotify(ShellItemUpdated, ShellUnicodePath, path, IntPtr.Zero);
    }

    internal static string ShortcutTarget(string path) {
        if (!File.Exists(path)) return null;
        Type type = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(type);
        object link = type.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
        return (string)link.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, link, null);
    }

    internal static void RemoveShortcut(string path, string expectedTarget) {
        string target = ShortcutTarget(path);
        if (!String.IsNullOrWhiteSpace(target) && String.Equals(Path.GetFullPath(target), expectedTarget, StringComparison.OrdinalIgnoreCase))
            File.Delete(path);
    }

    internal static void Register(string root, IEnumerable<string> files) {
        var owned = new List<string>(files);
        owned.Add(ManifestName);
        File.WriteAllText(Path.Combine(root, ManifestName),
            Json.Serialize(new Manifest { Product = "NOMA", Root = root, Files = owned.ToArray() }), Encoding.UTF8);
        using (var key = Registry.CurrentUser.CreateSubKey(RegistryPath(root))) {
            key.SetValue("DisplayName", "NOMA");
            key.SetValue("DisplayVersion", Version);
            key.SetValue("Publisher", UiLanguage.Pick("Projet NOMA", "NOMA Project"));
            key.SetValue("InstallLocation", root);
            key.SetValue("DisplayIcon", Path.Combine(root, "NOMA.exe") + ",0");
            key.SetValue("UninstallString", Quote(Path.Combine(root, "Uninstall.exe")));
            key.SetValue("QuietUninstallString", Quote(Path.Combine(root, "Uninstall.exe")) + " --silent");
            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            key.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd"));
            long bytes = 0;
            foreach (string file in owned) bytes += new FileInfo(OwnedPath(root, file)).Length;
            key.SetValue("EstimatedSize", (int)Math.Min(Int32.MaxValue, (bytes + 1023) / 1024), RegistryValueKind.DWord);
        }
    }

    // Retire only old Vite chunks and the explicitly excluded Pillow modules.
    // These are considered only when the previous installer listed them.
    // Unknown files and all user content remain outside this transaction.
    internal static bool RetirableFile(string relative) {
        const string pil = @"runtime\Lib\site-packages\PIL\";
        if (relative.StartsWith(pil, StringComparison.OrdinalIgnoreCase)) {
            string file = relative.Substring(pil.Length);
            return System.Text.RegularExpressions.Regex.IsMatch(file,
                @"\A(ImageMath\.pyi?|_imagingmath(\.cp[0-9]+-win_amd64)?\.(pyd|pyi))\z",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant);
        }
        return System.Text.RegularExpressions.Regex.IsMatch(relative,
            @"\Aapp\\dist\\client\\assets\\[A-Za-z0-9._-]+-[A-Za-z0-9_-]{8}\.(js|css)\z",
            System.Text.RegularExpressions.RegexOptions.CultureInvariant);
    }

    internal sealed class RestoredException : IOException {
        internal RestoredException(string message, Exception failure) : base(message, failure) {}
    }

    // Stage first, then replace only validated program files. Roll back byte-for-byte
    // if copying or registration fails. data/ never enters the replacement set.
    internal static void ReplaceFiles(string root, string staged, IEnumerable<string> files, Action register, Action<int,int> copied = null, IEnumerable<string> obsolete = null) {
        root=Root(root); staged=Root(staged);
        var owned=new List<string>(files);
        var destinations=new List<string>();
        foreach(string relative in owned) {
            destinations.Add(OwnedPath(root,relative));
            if(!File.Exists(OwnedPath(staged,relative))) throw new Exception(UiLanguage.Pick("Fichier de préparation absent : ", "Missing staged file: ")+relative);
        }
        var retired = new List<string>();
        var next = new HashSet<string>(owned, StringComparer.OrdinalIgnoreCase);
        if (obsolete != null) {
            foreach (string relative in obsolete) {
                if (!RetirableFile(relative) || next.Contains(relative)) continue;
                if (File.Exists(OwnedPath(root, relative))) retired.Add(relative);
            }
        }
        string backup=Path.Combine(staged,"rollback-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(backup);
        var changed=new List<string>();
        string manifest=Path.Combine(root,ManifestName);
        byte[] previousManifest=File.Exists(manifest)?File.ReadAllBytes(manifest):null;
        var registryValues=new Dictionary<string,object>();
        var registryKinds=new Dictionary<string,RegistryValueKind>();
        bool hadRegistry=false;
        using(var key=Registry.CurrentUser.OpenSubKey(RegistryPath(root))) {
            if(key!=null){hadRegistry=true;foreach(string name in key.GetValueNames()){registryValues[name]=key.GetValue(name);registryKinds[name]=key.GetValueKind(name);}}
        }
        try {
            for(int i=0;i<owned.Count;i++) {
                string destination=destinations[i];
                if(File.Exists(destination)) {
                    string old=OwnedPath(backup,owned[i]);Directory.CreateDirectory(Path.GetDirectoryName(old));File.Copy(destination,old);
                }
                Directory.CreateDirectory(Path.GetDirectoryName(destination));
                // Record before opening: even a partially written file is restored.
                changed.Add(owned[i]);
                File.Copy(OwnedPath(staged,owned[i]),destination,true);
                if(copied != null) copied(i + 1, owned.Count);
            }
            foreach (string relative in retired) {
                string old = OwnedPath(backup, relative);
                Directory.CreateDirectory(Path.GetDirectoryName(old));
                string path = OwnedPath(root, relative);
                File.Copy(path, old);
                changed.Add(relative);
                File.Delete(path);
            }
            register();
        } catch(Exception failure) {
            var recovery=new List<string>();
            changed.Reverse();
            foreach(string relative in changed) {
                try {string old=OwnedPath(backup,relative),destination=OwnedPath(root,relative);
                    if(File.Exists(old))File.Copy(old,destination,true);else if(File.Exists(destination))File.Delete(destination);
                } catch(Exception e){recovery.Add(relative+": "+e.Message);}
            }
            try {
                if(previousManifest!=null)File.WriteAllBytes(manifest,previousManifest);else if(File.Exists(manifest))File.Delete(manifest);
                if(hadRegistry)using(var key=Registry.CurrentUser.CreateSubKey(RegistryPath(root))){foreach(string name in key.GetValueNames())key.DeleteValue(name);foreach(var item in registryValues)key.SetValue(item.Key,item.Value,registryKinds[item.Key]);}
                else Registry.CurrentUser.DeleteSubKeyTree(RegistryPath(root),false);
            }catch(Exception e){recovery.Add(UiLanguage.Pick("Enregistrement Windows : ", "Windows registration: ")+e.Message);}
            if(recovery.Count>0)throw new Exception(UiLanguage.Pick("Échec de mise à jour. La restauration est incomplète ; conservez ce dossier : ", "The update failed and recovery is incomplete. Keep this folder: ")+backup+"\n"+String.Join("\n",recovery),failure);
            throw new RestoredException(UiLanguage.Pick("La mise à jour a échoué. Les fichiers précédents et les données ont été conservés.\n", "The update failed. Your previous files and data have been preserved.\n")+failure.Message,failure);
        }
    }
}
