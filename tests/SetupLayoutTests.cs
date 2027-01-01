using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;

// Runs against the actual Windows installer. Simulate scale changes through the
// same layout path as WM_DPICHANGED. Never click the action that writes files.
internal static class SetupLayoutTests {
    const BindingFlags Internal = BindingFlags.Instance | BindingFlags.NonPublic;
    static Type type;
    static int checks;
    static void Check(bool ok, string error) {
        ++checks;
        if (!ok) throw new Exception(error);
    }
    static void Call(Form form, string name, params object[] args) {
        type.GetMethod(name, Internal).Invoke(form, args);
    }
    static T Field<T>(Form form, string name) {
        return (T)type.GetField(name, Internal).GetValue(form);
    }
    static void CheckButtonCorners(Button button, string context) {
        if (SystemInformation.HighContrast) return;
        // A reused buffer with black pixels exposed the square behind the rounded corners.
        using (var buffer = new Bitmap(button.Width,button.Height))
        using (var graphics = Graphics.FromImage(buffer)) {
            graphics.Clear(Color.Black);
            using (var args = new PaintEventArgs(graphics,button.ClientRectangle))
                button.GetType().GetMethod("OnPaint",Internal).Invoke(button,new object[]{args});
            int expected = button.Parent.BackColor.ToArgb();
            foreach (int x in new[]{0,button.Width-1})
                foreach (int y in new[]{0,button.Height-1})
                    Check(buffer.GetPixel(x,y).ToArgb()==expected,context+" incorrect corner on "+button.Name);
        }
    }

    static void CheckControls(Control panel, string context) {
        var visible = panel.Controls.Cast<Control>().Where(c => c.Visible).ToArray();
        for (int i = 0; i < visible.Length; i++) {
            var item = visible[i];
            Check(item.Width > 0 && item.Height > 0 && panel.ClientRectangle.Contains(item.Bounds),
                context + " outside " + item.Text + " " + item.Bounds + " within " + panel.ClientRectangle);
            for (int j = i + 1; j < visible.Length; j++)
                Check(!item.Bounds.IntersectsWith(visible[j].Bounds),
                    context + " overlapping " + item.Text + " and " + visible[j].Text);
            if (item is Button) CheckButtonCorners((Button)item,context);
            if (item is Button || item is Label) {
                var layout = TextRenderer.MeasureText(item.Text,item.Font,new Size(item.Width,Int32.MaxValue),
                    TextFormatFlags.WordBreak | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                Check(layout.Height <= item.Height && layout.Width <= item.Width, context + " clipped " + item.Text + " " + item.Size + " needs " + layout);
            }
            if (item is Panel) CheckControls(item,context);
        }
    }

    static void TestSize(string path, Size size, int dpi, bool update, bool english, string images) {
        using (var form = (Form)Activator.CreateInstance(type, Internal, null, new object[]{path},null)) {
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(-12000,-12000);
            form.ShowInTaskbar = false;
            form.Show();
            Call(form,"ApplyScale",dpi / 100f);
            form.ClientSize = new Size(size.Width*dpi/100,size.Height*dpi/100);
            var viewport = Field<Panel>(form,"viewport");
            var sheet = Field<Panel>(form,"sheet");
            var input = Field<TextBox>(form,"directory");
            var button = Field<Button>(form,"install");
            var secondary = Field<Button>(form,"secondary");
            var shortcut = Field<CheckBox>(form,"shortcut");
            var language = Field<ComboBox>(form,"language");
            Check(language.SelectedIndex == (update ? 1 : 0), "Default or previous language was ignored");
            Check(!Field<bool>(form,"languageChanged"),"Setup overwrote an untouched language");
            language.SelectedIndex = english ? 1 : 2;
            Application.DoEvents();
            var pageType = type.GetNestedType("Page",BindingFlags.NonPublic);
            string prefix = (english ? "en-" : "fr-") + (update ? "update" : "install") + "-" + size.Width + "-" + dpi;
            for (int page = 0; page < 4; page++) {
                if (page >= 2) Call(form,"ShowPage",Enum.ToObject(pageType,page),null);
                if (page == 2) Call(form,"ProgressChanged",48,english ? "62.3 of 99.0 MB extracted" : "62,3 Mo sur 99,0 Mo décompressés");
                Application.DoEvents();
                string context = prefix + "-" + page;
                Check(input.Visible == (page == 1) && shortcut.Visible == (page == 1),context + " incorrect options");
                Check(button.Visible == (page != 2),context + " incorrect main button");
                Check(language.Visible == (page < 2),context + " unexpected language control");
                Check(language.SelectedIndex == (english ? 1 : 2),context + " language reset during navigation");
                Check(language.AccessibleName == (english ? "NOMA language" : "Langue de NOMA"),context + " accessible name");
                Check(input.AccessibleName == (english ? "Installation folder" : "Dossier d’installation"),context + " path accessibility");
                Check(secondary.Text == (page == 1 ? (english ? "Back" : "Retour") : page == 3 ? (english ? "Close" : "Fermer") : (english ? "Cancel" : "Annuler")),context + " secondary label");
                Check(viewport.ClientSize.Width >= sheet.Width, context + " horizontal scrolling");


                if (images != null && (!update || page <= 1)) {
                    // Keep the account name and temp directory out of example screenshots.
                    if (page == 1) {
                        type.GetField("initialPath", Internal).SetValue(form, @"C:\Applications\NOMA");
                        input.Text = @"C:\Applications\NOMA";
                    }
                    using (var bitmap = new Bitmap(sheet.Width,sheet.Height)) {
                        sheet.DrawToBitmap(bitmap,new Rectangle(Point.Empty,bitmap.Size));
                        bitmap.Save(Path.Combine(images,context+".png"),ImageFormat.Png);
                    }
                    if (page == 1) {
                        type.GetField("initialPath", Internal).SetValue(form,path);
                        input.Text = path;
                    }
                }
                CheckControls(sheet,context);
                Check(!viewport.HorizontalScroll.Visible,context + " horizontal bar " + viewport.ClientSize + " sheet=" + sheet.Bounds + " max=" + viewport.HorizontalScroll.Maximum);
                if (page == 0) {
                    Check(button.Text == (english ? "Continue" : "Continuer") && form.AcceptButton == button,"Welcome navigation");
                    button.PerformClick();
                    Application.DoEvents();
                    shortcut.Checked = false;
                    language.SelectedIndex = english ? 2 : 1;
                    Check(secondary.Text == (english ? "Retour" : "Back"),"Secondary label should change immediately");
                    language.SelectedIndex = english ? 1 : 2;
                    Check(input.Text == path && !shortcut.Checked,"Language changed the destination or shortcut");
                    secondary.PerformClick();
                    Application.DoEvents();
                    Check(!input.Visible,"Back navigation");
                    button.PerformClick();
                    Application.DoEvents();
                    Check(!shortcut.Checked,"Preserve shortcut choice");
                    shortcut.Checked = true;
                } else if (page == 1) {
                    Check(button.Text == (english ? (update ? "Update" : "Install NOMA") : (update ? "Mettre à jour" : "Installer NOMA")),"Wrong action");
                    input.Text = @"C:\Applications\Second dossier\NOMA";
                    Check(button.Text == (english ? "Install NOMA" : "Installer NOMA"),"Changed destination labelled update");
                    input.Text = path;
                } else if (page == 2) {
                    Check(secondary.Enabled && form.AcceptButton == null,"Cancel missing in preparation");
                    Check(Field<Label>(form, "percent").Text == (english ? "48%" : "48 %"),"Progress locale");
                    Call(form,"ProgressChanged",75,english ? "Installing NOMA…" : "Mise en place du programme…");
                    Check(!secondary.Enabled,"Commit can be cancelled");
                } else {
                    Check(button.Text == (english ? "Open NOMA" : "Ouvrir NOMA") && secondary.Enabled,"Finish actions");
                }
            }
            form.Close();
        }
    }
    [STAThread]
    static int Main(string[] args) {
        try { return Run(args); }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }

    static int Run(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        type = Assembly.LoadFrom(Path.GetFullPath(args[0])).GetType("NomaSetup",true);
        string previous = Path.Combine(Path.GetTempPath(),"noma-layout-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(previous);
        string previousData = Path.Combine(previous,"data");
        string preference = Path.Combine(previousData,"ui-language.txt");
        Directory.CreateDirectory(previousData);
        try {
            File.WriteAllText(Path.Combine(previous,"install-manifest.json"),"{}");
            File.WriteAllText(Path.Combine(previous,"NOMA.exe"),"layout fixture");
            File.WriteAllText(preference,"en");
            foreach (var size in new[]{new Size(656,488),new Size(540,430),new Size(480,380),new Size(360,300),new Size(320,270)}) {
                foreach (int dpi in new[]{100,125,150,200}) {
                    foreach (bool update in new[]{false,true})
                        foreach (bool english in new[]{false,true})
                            TestSize(update ? previous : Path.Combine(previous,"fresh"),size,dpi,update,english,args.Length > 1 ? args[1] : null);
                }
            }
            Check(File.ReadAllText(preference) == "en" && !Directory.Exists(Path.Combine(previous,"fresh")),
                "Previewing the language changed the file system");
        } finally {
            File.Delete(preference);
            Directory.Delete(previousData);
            File.Delete(Path.Combine(previous,"NOMA.exe"));
            File.Delete(Path.Combine(previous,"install-manifest.json"));
            Directory.Delete(previous);
        }
        Console.WriteLine("Passed {0} checks on 320 setup views in English and French, including reflow and simulated DPI changes.",checks);
        return 0;
    }
}

