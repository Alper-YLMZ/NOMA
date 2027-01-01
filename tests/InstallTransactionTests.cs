using System;
using System.IO;

internal static class InstallTransactionTests {
    static void CheckLanguage(string root) {
        string data = Path.Combine(root,"data"), file = Path.Combine(data,UiLanguage.FileName);
        if (UiLanguage.FromWindowsId(0x040c) != "fr" || UiLanguage.FromWindowsId(0x0c0c) != "fr"
            || UiLanguage.FromWindowsId(0x0409) != "en" || UiLanguage.FromWindowsId(0x041f) != "en")
            throw new Exception("Windows display language mapping failed");
        UiLanguage.Load(data);
        if (UiLanguage.Choice != "system") throw new Exception("First launch must follow Windows");
        foreach (var choice in new[]{"fr","en","system","en"}) {
            UiLanguage.Select(choice);
            InstallSupport.SaveLanguage(root,true);
            if (File.ReadAllText(file) != choice || new FileInfo(file).Length != choice.Length)
                throw new Exception("Language marker is not plain ASCII");
            UiLanguage.Select("invalid");
            UiLanguage.Load(data);
            var resolved = choice == "system" ? UiLanguage.SystemLanguage : choice;
            if (UiLanguage.Choice != choice || UiLanguage.Pick("fr","en") != resolved)
                throw new Exception("Language did not survive a fresh launch");
        }
        UiLanguage.Select("fr");
        InstallSupport.SaveLanguage(root,false);
        if (File.ReadAllText(file) != "en") throw new Exception("An update replaced the stored language");
        foreach (var malformed in new[]{"", "EN", "fr\n", "en-us", "foobar", new string('x', 8192)}) {
            File.WriteAllText(file, malformed);
            UiLanguage.Load(data);
            if (UiLanguage.Choice != "system") throw new Exception("Invalid language marker accepted");
        }
        UiLanguage.Select("fr");
        InstallSupport.SaveLanguage(root,true);
        bool rejected = false;
        try { InstallSupport.OwnedPath(root,Path.Combine("data", UiLanguage.FileName)); }
        catch (Exception) { rejected = true; }
        if (!rejected) throw new Exception("Payload can overwrite language preference");
    }

    static int Main(string[] args) {
        string area=Path.GetFullPath(args[0]);
        string root=Path.Combine(area,"target"),stage=Path.Combine(area,"stage");
        Directory.CreateDirectory(root);Directory.CreateDirectory(stage);Directory.CreateDirectory(Path.Combine(root,"data"));
        CheckLanguage(root);
        File.WriteAllText(Path.Combine(root,"data","conversation.txt"),"keep private data");
        File.WriteAllText(Path.Combine(root,"unknown.txt"),"unowned");
        File.WriteAllText(Path.Combine(root,"old.txt"),"original");
        File.WriteAllText(Path.Combine(stage,"old.txt"),"replacement");
        File.WriteAllText(Path.Combine(stage,"new.txt"),"new program file");
        string oldBundle = @"app\dist\client\assets\index-A7d914_b.js";
        string newBundle = @"app\dist\client\assets\index-QWER0123.js";
        string custom = @"app\dist\client\assets\my-widget.js";
        string untracked = @"app\dist\client\assets\own-12345678.css";
        Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(root, oldBundle)));
        Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(stage, newBundle)));
        foreach (var name in new[]{oldBundle,newBundle,custom,untracked}) File.WriteAllText(Path.Combine(root,name),"previous");
        File.WriteAllText(Path.Combine(stage,newBundle),"current");
        string oldExtension = @"runtime\Lib\site-packages\PIL\_imagingmath.cp313-win_amd64.pyd";
        string oldModule = @"runtime\Lib\site-packages\PIL\ImageMath.py";
        string keep = @"runtime\Lib\site-packages\PIL\_imaging.cp313-win_amd64.pyd";
        Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(root, oldExtension)));
        foreach (var name in new[]{oldExtension, oldModule, keep}) File.WriteAllText(Path.Combine(root, name), "previous");
        string[] program = {"old.txt","new.txt",newBundle};
        string[] before = {oldExtension,oldModule,keep,oldBundle,newBundle,custom,"unknown.txt",@"data\conversation.txt"};
        bool failed=false;
        try {
            InstallSupport.ReplaceFiles(root,stage,program,()=>{
                if (File.Exists(Path.Combine(root,oldBundle))) throw new Exception("Obsolete asset still registered");
                throw new Exception("simulated registration failure");
            }, null,before);
        } catch (InstallSupport.RestoredException e) {
            failed = e.InnerException.Message == "simulated registration failure";
        }
        foreach (var name in new[]{oldBundle,newBundle,custom,untracked,oldExtension,oldModule,keep})
            if (File.ReadAllText(Path.Combine(root,name))!="previous") throw new Exception("Failed to restore asset " + name);
        if(!failed||File.ReadAllText(Path.Combine(root,"old.txt"))!="original"||File.Exists(Path.Combine(root,"new.txt")))throw new Exception("Rollback failed");
        if (File.ReadAllText(Path.Combine(root,"data",UiLanguage.FileName)) != "fr") throw new Exception("Rollback changed language");
        if(File.ReadAllText(Path.Combine(root,"data","conversation.txt"))!="keep private data"||File.ReadAllText(Path.Combine(root,"unknown.txt"))!="unowned")throw new Exception("User files were changed");
        InstallSupport.ReplaceFiles(root,stage,program,()=>{},null,before);
        if (File.Exists(Path.Combine(root, oldExtension)) || File.Exists(Path.Combine(root, oldModule))
            || !File.Exists(Path.Combine(root, keep))) throw new Exception("Retired Pillow modules");
        if (File.Exists(Path.Combine(root,oldBundle)) || File.ReadAllText(Path.Combine(root,newBundle))!="current")
            throw new Exception("Stale bundle cleanup failed");
        foreach (var name in new[]{custom,untracked,"unknown.txt",@"data\conversation.txt"})
            if (!File.Exists(Path.Combine(root,name))) throw new Exception("Unexpected cleanup " + name);
        if(File.ReadAllText(Path.Combine(root,"old.txt"))!="replacement"||!File.Exists(Path.Combine(root,"new.txt")))throw new Exception("Successful replacement failed");
        bool rejected=false;
        try{InstallSupport.ReplaceFiles(root,stage,new[]{@"data\conversation.txt"},()=>{});}catch(Exception){rejected=true;}
        if(!rejected)throw new Exception("Data write not rejected");
        string obsoleteLauncher = Path.Combine(stage, "NOMA.exe");
        string currentLauncher = Path.Combine(root, "NOMA.exe");
        string shortcut = Path.Combine(area, "NOMA.lnk");
        File.WriteAllText(obsoleteLauncher, "old launcher fixture");
        File.WriteAllText(currentLauncher, "new launcher fixture");
        InstallSupport.Shortcut(shortcut, obsoleteLauncher, stage);
        InstallSupport.Shortcut(shortcut, currentLauncher, root);
        if (InstallSupport.ShortcutTarget(shortcut) != currentLauncher)
            throw new Exception("Shortcut target stayed on the previous installation.");
        InstallSupport.RemoveShortcut(shortcut, obsoleteLauncher);
        if (!File.Exists(shortcut)) throw new Exception("Uninstalling the old installation removed the new shortcut.");
        Console.WriteLine("Language, rollback, successful update, file preservation and shortcut retargeting passed.");
        return 0;
    }
}
