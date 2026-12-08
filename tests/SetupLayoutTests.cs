using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;

internal static class SetupLayoutTests {
    [STAThread]
    static int Main(string[] args) {
        Application.EnableVisualStyles();
        var type = Assembly.LoadFrom(Path.GetFullPath(args[0])).GetType("NomaSetup", true);
        foreach (var size in new[] {new Size(680,520), new Size(480,380), new Size(360,300)}) {
            using (var form = (Form)Activator.CreateInstance(type, true)) {
                form.StartPosition = FormStartPosition.Manual;
                form.Location = new Point(-12000,-12000);
                form.ShowInTaskbar = false;
                form.Show();
                form.ClientSize = size;
                Application.DoEvents();
                var viewport = form.Controls.OfType<Panel>().Single();
                var grid = viewport.Controls.OfType<TableLayoutPanel>().Single();
                var folder = grid.Controls.OfType<TableLayoutPanel>().Single(panel => panel.Controls.OfType<TextBox>().Any());
                var input = folder.Controls.OfType<TextBox>().Single();
                input.Text = @"C:\Applications\NOMA";
                for (int page = 0; page < 2; page++) {
                    if (input.Visible != (page == 1)) throw new Exception("Folder visibility");
                    var button = grid.Controls.OfType<TableLayoutPanel>().SelectMany(panel => panel.Controls.OfType<Button>()).Single(b => b.Text == (page == 0 ? "Continuer" : "Installer NOMA"));
                    grid.PerformLayout();
                    var visible = grid.Controls.Cast<Control>().Where(c => c.Visible).ToArray();
                    for (int i = 0; i < visible.Length; i++) {
                        if (visible[i].Width <= 0 || visible[i].Height <= 0)
                            throw new Exception("Unusable control " + visible[i].Text);
                        for (int j = i + 1; j < visible.Length; j++)
                            if (visible[i].Bounds.IntersectsWith(visible[j].Bounds))
                                throw new Exception("Overlapping controls " + visible[i].Text + " and " + visible[j].Text);
                    }
                    if (size.Width == 680 && args.Length > 1)
                        using (var bitmap = new Bitmap(form.ClientSize.Width, form.ClientSize.Height)) {
                            viewport.DrawToBitmap(bitmap,new Rectangle(Point.Empty,bitmap.Size));
                            bitmap.Save(Path.Combine(args[1],page == 0 ? "setup-welcome.png" : "setup-options.png"));
                        }
                    if (page == 0) {button.PerformClick(); Application.DoEvents();}
                }
                Console.WriteLine("Welcome and options passed at " + size.Width + "x" + size.Height);
                form.Close();
            }
        }
        return 0;
    }
}

