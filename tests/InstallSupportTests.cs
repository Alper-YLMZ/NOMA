using System;
using System.IO;

internal static class InstallSupportTests {
    static int Main(string[] args) {
        string root = InstallSupport.Root(args[0]);
        if (args.Length > 1 && args[1] == "close") {
            if (!InstallSupport.Running(root)) throw new Exception("Test instance should be running.");
            InstallSupport.EnsureStopped(root, true);
            if (InstallSupport.Running(root)) throw new Exception("Graceful close failed.");
            Console.WriteLine("Graceful close passed.");
            return 0;
        }
        foreach (string forbidden in new[] { @"..\outside.txt", @"data\noma.sqlite3", @"data\models\private.gguf", @"C:\outside.txt" }) {
            bool refused = false;
            try { InstallSupport.OwnedPath(root, forbidden); }
            catch (Exception) { refused = true; }
            if (!refused) throw new Exception("Unsafe path accepted: " + forbidden);
        }
        if (InstallSupport.OwnedPath(root, @"app\noma.py") != Path.Combine(root, "app", "noma.py"))
            throw new Exception("Valid app path rejected.");
        var manifest = InstallSupport.Json.Deserialize<InstallSupport.Manifest>(
            File.ReadAllText(Path.Combine(root, InstallSupport.ManifestName)));
        if (manifest.Product != "NOMA" || manifest.Root != root)
            throw new Exception("Manifest round trip failed.");
        Console.WriteLine("Path protection and manifest tests passed.");
        return 0;
    }
}
