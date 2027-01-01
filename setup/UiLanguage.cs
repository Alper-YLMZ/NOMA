using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

// The three native programs and the local service share this small preference.
// It lives beside startup-motion.txt, outside the installed program manifest.
internal static class UiLanguage {
    internal const string FileName = "ui-language.txt";
    internal static string Choice { get; private set; }
    internal static readonly string SystemLanguage = FromWindowsId(GetUserDefaultUILanguage());
    internal static bool English { get { return (Choice == "system" ? SystemLanguage : Choice) == "en"; } }

    [DllImport("kernel32.dll")]
    static extern ushort GetUserDefaultUILanguage();

    static UiLanguage() { Choice = "system"; }

    // PRIMARYLANGID, covering all French display variants regardless of region.
    internal static string FromWindowsId(ushort languageId) {
        return (languageId & 0x03ff) == 0x0c ? "fr" : "en";
    }

    internal static string Pick(string french, string english) {
        return English ? english : french;
    }

    internal static void Select(string choice) {
        Choice = choice == "fr" || choice == "en" ? choice : "system";
    }

    internal static void Load(string data) {
        Select("system");
        string file = Path.Combine(data, FileName);
        try {
            if (!File.Exists(file) || (File.GetAttributes(data) & FileAttributes.ReparsePoint) != 0
                || (File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) return;
            using (var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete)) {
                long length = stream.Length;
                if (length != 2 && length != 6) return;
                var bytes = new byte[length];
                if (stream.Read(bytes, 0, bytes.Length) == bytes.Length)
                    Select(Encoding.ASCII.GetString(bytes));
            }
        } catch (IOException) { }
          catch (UnauthorizedAccessException) { }
    }
}
