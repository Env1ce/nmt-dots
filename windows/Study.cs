using System;
using System.IO;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class Study : Form {
    private readonly WebView2 view = new WebView2();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread] static void Main(){
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.Run(new Study());
    }
    Study(){
        Text="Мій НМТ";
        Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        Width=Math.Min(1260, Screen.PrimaryScreen.WorkingArea.Width);
        Height=Math.Min(920, Screen.PrimaryScreen.WorkingArea.Height);
        MinimumSize=new System.Drawing.Size(370,520);
        view.Dock=DockStyle.Fill;
        Controls.Add(view);
        Shown+=async (sender,e)=>{
            try{
                string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"MiiNMT","Profile");
                await view.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null,profile));
                var engine=view.CoreWebView2;
                engine.WebMessageReceived+=async (s,args)=>{
                    if(!args.Source.StartsWith("https://nmt.local/index.html",StringComparison.Ordinal)) return;
                    string message=args.TryGetWebMessageAsString();
                    if(message==null || !message.StartsWith("sync:") || message.Length>1500000) return;
                    string result=await Task.Run(()=>Exchange(message.Substring(5)));
                    if(!view.IsDisposed && engine.Source.StartsWith("https://nmt.local/"))
                        engine.PostWebMessageAsString("progress:"+result);
                };
                engine.SetVirtualHostNameToFolderMapping("nmt.local",Path.Combine(Application.StartupPath,"docs"),CoreWebView2HostResourceAccessKind.Deny);
                engine.NewWindowRequested+=(s,args)=>{args.Handled=true;External(args.Uri);};
                engine.NavigationStarting+=(s,args)=>{
                    if(!args.Uri.StartsWith("https://nmt.local/")){
                        args.Cancel=true;
                        External(args.Uri);
                    }
                };
                engine.Navigate("https://nmt.local/index.html");
            }catch(Exception ex){
                MessageBox.Show(ex.Message,Text);Close();
            }
        };
    }
    static string Exchange(string json){
        try {
            string dir=Path.Combine(Application.StartupPath,"sync");
            string data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"MiiNMT","sync");
            var start=new ProcessStartInfo(File.ReadAllText(Path.Combine(dir,"runtime.txt")).Trim(),
                "-cp \"worker;jsch.jar;json.jar\" ua.env1ce.nmt.Progress \""+data+"\"");
            start.WorkingDirectory=dir;
            start.UseShellExecute=false;
            start.CreateNoWindow=true;
            start.RedirectStandardInput=true;
            start.RedirectStandardOutput=true;
            using(var p=Process.Start(start)){
                p.StandardInput.WriteLine(json);
                p.StandardInput.Close();
                var output=p.StandardOutput.ReadToEndAsync();
                if(!p.WaitForExit(55000)){p.Kill();return "offline";}
                return p.ExitCode==0 ? output.Result.Trim() : "offline";
            }
        }catch(Exception){return "offline";}
    }
    static void External(string address){
        Uri uri;
        if(Uri.TryCreate(address,UriKind.Absolute,out uri) && uri.Scheme=="https")
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});
    }
}
