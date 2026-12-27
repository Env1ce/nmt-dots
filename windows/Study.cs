using System;
using System.IO;
using System.Windows.Forms;
using System.Diagnostics;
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
    static void External(string address){
        Uri uri;
        if(Uri.TryCreate(address,UriKind.Absolute,out uri) && uri.Scheme=="https")
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});
    }
}
