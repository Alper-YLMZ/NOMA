using System;
using System.IO;

internal static class InstallTransactionTests {
    static int Main(string[] args) {
        string area=Path.GetFullPath(args[0]);
        string root=Path.Combine(area,"target"),stage=Path.Combine(area,"stage");
        Directory.CreateDirectory(root);Directory.CreateDirectory(stage);Directory.CreateDirectory(Path.Combine(root,"data"));
        File.WriteAllText(Path.Combine(root,"data","conversation.txt"),"keep private data");
        File.WriteAllText(Path.Combine(root,"unknown.txt"),"unowned");
        File.WriteAllText(Path.Combine(root,"old.txt"),"original");
        File.WriteAllText(Path.Combine(stage,"old.txt"),"replacement");
        File.WriteAllText(Path.Combine(stage,"new.txt"),"new program file");
        bool failed=false;
        try{InstallSupport.ReplaceFiles(root,stage,new[]{"old.txt","new.txt"},()=>{throw new Exception("simulated registration failure");});}
        catch(Exception){failed=true;}
        if(!failed||File.ReadAllText(Path.Combine(root,"old.txt"))!="original"||File.Exists(Path.Combine(root,"new.txt")))throw new Exception("Rollback failed");
        if(File.ReadAllText(Path.Combine(root,"data","conversation.txt"))!="keep private data"||File.ReadAllText(Path.Combine(root,"unknown.txt"))!="unowned")throw new Exception("User files were changed");
        InstallSupport.ReplaceFiles(root,stage,new[]{"old.txt","new.txt"},()=>{});
        if(File.ReadAllText(Path.Combine(root,"old.txt"))!="replacement"||!File.Exists(Path.Combine(root,"new.txt")))throw new Exception("Successful replacement failed");
        bool rejected=false;
        try{InstallSupport.ReplaceFiles(root,stage,new[]{@"data\conversation.txt"},()=>{});}catch(Exception){rejected=true;}
        if(!rejected)throw new Exception("Data write not rejected");
        Console.WriteLine("Rollback, successful update, user-data and unknown-file preservation passed.");return 0;
    }
}
