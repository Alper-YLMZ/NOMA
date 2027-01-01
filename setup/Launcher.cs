using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyVersion("0.8.5.0")]
[assembly: AssemblyFileVersion("0.8.5.0")]

// Small, readable launcher for the unmodified official Python runtime.
// Arguments go directly to CreateProcess, never through cmd or PowerShell.
class NomaLauncher {
    static string Quote(string value) {
        var result=new StringBuilder("\"");int slashes=0;
        foreach(char character in value){
            if(character=='\\'){slashes++;continue;}
            if(character=='"'){result.Append('\\',slashes*2+1);result.Append('"');slashes=0;continue;}
            result.Append('\\',slashes);slashes=0;result.Append(character);
        }
        result.Append('\\',slashes*2);result.Append('"');return result.ToString();
    }
    [STAThread] static int Main(string[] args) {
        try {
            string root=AppDomain.CurrentDomain.BaseDirectory;
            string python=Path.Combine(root,"runtime","pythonw.exe");
            string script=Path.Combine(root,"app","noma.py");
            int index=Array.IndexOf(args,"--data-dir");
            string data=index>=0 && index+1<args.Length?Path.GetFullPath(args[index+1]):Path.Combine(root,"data");
            UiLanguage.Load(data);
            if(!File.Exists(python)||!File.Exists(script))throw new Exception(UiLanguage.Pick(
                "L’installation est incomplète. Relancez le setup NOMA.",
                "The installation is incomplete. Run the NOMA installer again."));
            var arguments=new StringBuilder(Quote(script));bool customData=false;
            foreach(string argument in args)if(argument=="--data-dir")customData=true;
            if(!customData)arguments.Append(" --data-dir "+Quote(Path.Combine(root,"data")));
            foreach(string argument in args)arguments.Append(" "+Quote(argument));
            var start=new ProcessStartInfo(python,arguments.ToString()){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root};
            if(args.Contains("--no-browser")) {
                using(var process=Process.Start(start)){process.WaitForExit();return process.ExitCode;}
            }
            start.Arguments += " --no-browser";
            return DesktopWindow.Run(start,data);
        }catch(Exception exception){MessageBox.Show(exception.Message,"NOMA",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
}
