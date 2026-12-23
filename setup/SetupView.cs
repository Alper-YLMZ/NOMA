using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

// The form owns the navigation and native controls. Drawing is limited to the
// ribbon, chrome and illustrations. Keyboard and accessibility use WinForms.
partial class NomaSetup {
    enum Page { Welcome, Options, Installing, Done }
    static readonly bool HighContrast = SystemInformation.HighContrast;
    static readonly Color Paper = HighContrast ? SystemColors.Window : Color.White;
    static readonly Color Ink = HighContrast ? SystemColors.WindowText : Color.FromArgb(36, 31, 44);
    static readonly Color Muted = HighContrast ? SystemColors.WindowText : Color.FromArgb(94, 88, 106);
    static readonly Color Accent = HighContrast ? SystemColors.Highlight : Color.FromArgb(99, 64, 130);
    static readonly Color Rule = HighContrast ? SystemColors.WindowText : Color.FromArgb(231, 228, 237);
    const TextFormatFlags Wrap = TextFormatFlags.WordBreak | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;

    readonly Panel viewport = new Panel { Dock = DockStyle.Fill, AutoScroll = true };
    readonly Surface sheet = new Surface();
    readonly Surface banner = new Surface();
    readonly Label wordmark = Caption("NOMA", false);
    readonly Label version = Caption(InstallSupport.Version, true);
    readonly Label heading = Caption("", false);
    readonly Label description = Caption("", true);
    readonly Label first = Caption("", false);
    readonly Label detail = Caption("", true);
    readonly Label second = Caption("", false);
    readonly Label status = Caption("", true);
    readonly Label percent = Caption("", false);
    readonly Surface pathField = new Surface();
    readonly TextBox directory = new TextBox { Name="directory", BorderStyle=BorderStyle.None, AccessibleName="Dossier d’installation", TabIndex=0 };
    readonly CheckBox shortcut = new CheckBox { Name="shortcut", Text="Créer un raccourci sur le Bureau", Checked=true, TabIndex=2 };
    readonly Command browse = new Command { Name="browse", Text="Parcourir…", TabIndex=1 };
    readonly Command secondary = new Command { Name="secondary", TabIndex=3, Quiet=true };
    readonly Command install = new Command { Name="install", TabIndex=4, Primary=true };
    readonly List<Font> fonts = new List<Font>();
    readonly Bitmap mark;
    readonly string initialPath;
    readonly bool existing;
    Page page;
    int amount, footerY;
    float scale;
    bool arranging;

    sealed class Surface : Panel {
        public Surface() { DoubleBuffered = true; ResizeRedraw = true; TabStop = false; }
    }

    static Label Caption(string text, bool muted) {
        return new Label { Text=text, ForeColor=muted ? Muted : Ink, BackColor=Color.Transparent,
            TextAlign=ContentAlignment.MiddleLeft, UseMnemonic=false, TabStop=false, Margin=Padding.Empty };
    }

    NomaSetup() : this(DefaultPath) {}
    NomaSetup(string path) {
        initialPath = path;
        existing = File.Exists(Path.Combine(path, InstallSupport.ManifestName)) && File.Exists(Path.Combine(path, "NOMA.exe"));
        AutoScaleMode = AutoScaleMode.None;
        StartPosition = FormStartPosition.CenterScreen;
        Text = existing ? "Mise à jour de NOMA" : "Installation de NOMA";
        var assembly = Assembly.GetExecutingAssembly();
        Icon = Icon.ExtractAssociatedIcon(assembly.Location);
        using (var stream = assembly.GetManifestResourceStream("NomaMark"))
        using (var bitmap = Image.FromStream(stream)) mark = new Bitmap(bitmap);
        BackColor = sheet.BackColor = pathField.BackColor = Paper;
        ForeColor = Ink;
        directory.Text = path;
        directory.BackColor = Paper;
        directory.ForeColor = Ink;
        directory.Enter += (s,e) => pathField.Invalidate();
        directory.Leave += (s,e) => pathField.Invalidate();
        directory.TextChanged += (s,e) => { if (page == Page.Options) OptionsChanged(); };
        pathField.TabIndex = 0;
        pathField.Controls.Add(directory);
        pathField.Paint += PaintPath;
        banner.Controls.AddRange(new Control[]{wordmark,version,heading,description});
        banner.Paint += PaintBanner;
        sheet.Controls.AddRange(new Control[] {banner, first, detail, second, status, percent, pathField, browse, shortcut, secondary, install});
        sheet.Paint += PaintDetails;
        // Stretch horizontally. The viewport should only ever scroll vertically.
        sheet.Dock = DockStyle.Top;
        sheet.SizeChanged += (s,e) => Arrange();
        viewport.Controls.Add(sheet);
        Controls.Add(viewport);
        viewport.ClientSizeChanged += (s,e) => Arrange();
        browse.Click += Browse;
        install.Click += Continue;
        secondary.Click += (s,e) => {
            if (page == Page.Options) ShowPage(Page.Welcome);
            else Close();
        };
        FormClosing += CancelOrClose;
        using (var g = CreateGraphics()) ApplyScale(g.DpiX / 96f);
        ShowPage(Page.Welcome);
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        ClientSize = new Size(Px(656), Px(488));
        Size = new Size(Math.Min(Width, area.Width - Px(16)), Math.Min(Height, area.Height - Px(16)));
        Shown += (s,e) => { Arrange(); install.Focus(); viewport.AutoScrollPosition = Point.Empty; };
    }

    bool Updating {
        get { return existing && String.Equals(directory.Text.Trim().TrimEnd('\\'), initialPath, StringComparison.OrdinalIgnoreCase); }
    }

    void OptionsChanged() {
        install.Text = Updating ? "Mettre à jour" : "Installer NOMA";
        description.Text = Updating
            ? "Conservez le dossier actuel pour retrouver vos données."
            : "Choisissez où installer NOMA sur ce PC.";
        status.Text = Updating
            ? "Vos discussions, projets et modèles seront conservés."
            : "L’installation est réservée à votre compte Windows.";
        Arrange();
    }

    void ShowPage(Page next, string notice = null) {
        page = next;
        bool options = next == Page.Options, busy = next == Page.Installing;
        bool overview = next == Page.Welcome || next == Page.Done;
        viewport.AutoScrollPosition = Point.Empty;
        pathField.Visible = browse.Visible = shortcut.Visible = options;
        detail.Visible = second.Visible = overview;
        percent.Visible = busy;
        install.Visible = !busy;
        secondary.Enabled = true;
        secondary.Text = options ? "Retour" : next == Page.Done ? "Fermer" : "Annuler";
        AcceptButton = busy ? null : install;
        CancelButton = secondary;
        secondary.DialogResult = DialogResult.None;
        if (next == Page.Welcome) {
            heading.Text = existing ? "Mettre NOMA à jour" : "Bienvenue dans NOMA";
            description.Text = existing ? "Installez la nouvelle version sur cet ordinateur."
                : "Écrivez, explorez et développez en local.";
            first.Text = existing ? "Votre espace est préservé" : "Adapté à votre ordinateur";
            detail.Text = existing ? "Retrouvez vos discussions, vos projets et vos modèles."
                : "NOMA teste et sélectionne les modèles adaptés à votre PC.";
            second.Text = existing ? "Contrôle d’intégrité" : "Vos échanges restent sur ce PC";
            status.Text = existing ? "NOMA vérifie les fichiers avant de remplacer la version installée."
                : "Une fois les modèles téléchargés, discutez hors connexion.";
            install.Text = "Continuer";
        } else if (options) {
            heading.Text = "Options d’installation";
            first.Text = "Dossier d’installation";
            OptionsChanged();
            if (notice != null) status.Text = notice;
        } else if (busy) {
            heading.Text = Updating ? "Mise à jour en cours" : "Installation en cours";
            description.Text = "Gardez cette fenêtre ouverte.";
            ProgressChanged(0, "Vérification de l’archive…");
        } else {
            heading.Text = Updating ? "NOMA est à jour" : "NOMA est installée";
            description.Text = "La version " + InstallSupport.Version + " est prête à être utilisée.";
            first.Text = Updating ? "Reprenez votre travail" : "Personnalisez votre espace";
            detail.Text = Updating ? "Vos données sont restées dans leur dossier d’origine."
                : "Choisissez un thème et lancez le calibrage au premier démarrage.";
            second.Text = "Retrouvez NOMA";
            status.Text = shortcut.Checked ? "Ouvrez NOMA depuis le Bureau ou le menu Démarrer."
                : "Ouvrez NOMA depuis le menu Démarrer.";
            install.Text = "Ouvrir NOMA";
        }
        Arrange();
        if (Visible) {
            (busy ? secondary : install).Focus();
            viewport.AutoScrollPosition = Point.Empty;
        }
    }

    void ProgressChanged(int value, string message) {
        amount = Math.Max(0, Math.Min(100, value));
        commitStarted = amount >= 75;
        secondary.Enabled = !commitStarted;
        percent.Text = amount + " %";
        first.Text = amount < 5 ? "Vérification de l’archive" : amount < 75 ? "Préparation des fichiers"
            : amount < 97 ? "Installation des fichiers" : "Finalisation";
        status.Text = message;
        if (commitStarted) description.Text = "NOMA finalise les fichiers et les raccourcis.";
        Arrange();
    }

    int Px(int units) { return (int)Math.Round(units * scale, MidpointRounding.AwayFromZero); }

    Font Face(int size, bool bold = false) {
        var font = new Font("Century Gothic", size * scale, bold ? FontStyle.Bold : FontStyle.Regular, GraphicsUnit.Pixel);
        fonts.Add(font);
        return font;
    }

    void ApplyScale(float value) {
        if (scale == Math.Max(1f, value)) { Arrange(); return; }
        scale = Math.Max(1f, value);
        var previous = fonts.ToArray();
        fonts.Clear();
        MinimumSize = new Size(Px(320), Px(250));
        var body = Face(15);
        var emphasis = Face(16, true);
        wordmark.Font = Face(19, true);
        version.Font = Face(13, true);
        heading.Font = Face(29, true);
        first.Font = second.Font = percent.Font = emphasis;
        description.Font = detail.Font = status.Font = shortcut.Font = body;
        directory.Font = Face(14);
        foreach (var command in new[] { browse, secondary, install }) {
            command.Font = Face(15, true);
            command.ScaleFactor = scale;
        }
        foreach (var font in previous) font.Dispose();
        Arrange();
    }

    protected override void WndProc(ref Message message) {
        base.WndProc(ref message);
        if (message.Msg == 0x02E0 && scale > 0) ApplyScale((message.WParam.ToInt32() & 65535) / 96f);
    }

    protected override void Dispose(bool disposing) {
        if (disposing) {
            if (mark != null) mark.Dispose();
            foreach (var font in fonts) font.Dispose();
            fonts.Clear();
        }
        base.Dispose(disposing);
    }

    int Place(Label label, int x, int y, int width) {
        width = Math.Max(1, width);
        var needed = TextRenderer.MeasureText(label.Text, label.Font, new Size(Math.Max(1,width-Px(8)), Int32.MaxValue), Wrap);
        label.SetBounds(x, y, width, Math.Max(needed.Height, label.Font.Height) + Px(3));
        return label.Bottom;
    }

    // Compute intrinsic heights from the actual fonts. Reflow instead of shrinking
    // type at small screen sizes. The entire sheet remains keyboard scrollable.
    void Arrange() {
        if (arranging || scale <= 0 || viewport.ClientSize.Width <= 0) return;
        arranging = true;
        sheet.SuspendLayout();
        try {
            int w = viewport.ClientSize.Width;
            bool narrow = viewport.Width < Px(585);
            int pad = Px(narrow ? 20 : 36), full = w - 2*pad;
            int column = full - (narrow ? 0 : Px(156));
            int y = Px(narrow ? 18 : 28);
            wordmark.SetBounds(pad, y, TextRenderer.MeasureText(wordmark.Text,wordmark.Font).Width + Px(2), Px(27));
            version.SetBounds(wordmark.Right + Px(12), y, Px(62), Px(27));
            y = Place(heading, pad, wordmark.Bottom + Px(20), column);
            y = Place(description, pad, y + Px(7), column);
            int header = Math.Max(Px(narrow ? 144 : 182), y + Px(24));
            banner.SetBounds(0,0,w,header);
            y = header + Px(30);
            if (page == Page.Options) {
                y = Place(first,pad,y,full) + Px(9);
                bool stack = viewport.Width < Px(430);
                int button = Px(123), h = Px(42);
                pathField.SetBounds(pad,y,stack ? full : full - button - Px(10),h);
                directory.SetBounds(Px(13), (h - directory.PreferredHeight)/2, pathField.Width-Px(26), directory.PreferredHeight);
                browse.SetBounds(w-pad-button,stack ? y+h+Px(7) : y,button,h);
                y = browse.Bottom + Px(13);
                int textHeight = TextRenderer.MeasureText(shortcut.Text,shortcut.Font,new Size(Math.Max(1,full-Px(36)),Int32.MaxValue),Wrap).Height;
                shortcut.SetBounds(pad+Px(2),y,full-Px(2),Math.Max(Px(30),textHeight+Px(6)));
                y = Place(status,pad,shortcut.Bottom+Px(8),full);
            } else if (page == Page.Installing) {
                y += Px(22);
                Place(percent,w-pad-Px(74),y,Px(74));
                percent.TextAlign = ContentAlignment.MiddleRight;
                y = Place(first,pad,y,full-Px(78)) + Px(36);
                y = Place(status,pad,y,full);
            } else {
                int x = pad + Px(57);
                y = Place(first,x,y,w-x-pad) + Px(3);
                y = Place(detail,x,y,w-x-pad);
                y = Place(second,x,y+Px(22),w-x-pad) + Px(3);
                y = Place(status,x,y,w-x-pad);
            }
            int footer = Px(85);
            footerY = Math.Max(y + Px(26), viewport.ClientSize.Height - footer);
            int end = w - pad;
            int preferred = Math.Max(Px(142), TextRenderer.MeasureText(install.Text,install.Font).Width + Px(54));
            int main = Math.Min(preferred, full - Px(94));
            install.SetBounds(end-main,footerY+Px(19),main,Px(46));
            secondary.SetBounds((page == Page.Installing ? end : install.Left-Px(6))-Px(88),install.Top,Px(88),install.Height);
            sheet.Height = footerY+footer;
            sheet.Invalidate();
            banner.Invalidate();
        } finally {
            sheet.ResumeLayout(false);
            arranging = false;
        }
        // The native scrollbar can appear or disappear after setting the sheet height.
        if (sheet.Width != banner.Width && sheet.Width == viewport.ClientSize.Width) Arrange();
    }

    static GraphicsPath Rounded(RectangleF r, float radius) {
        var path = new GraphicsPath();
        float d = Math.Min(2 * radius, Math.Min(r.Width, r.Height));
        path.AddArc(r.Left,r.Top,d,d,180,90);
        path.AddArc(r.Right-d,r.Top,d,d,270,90);
        path.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);
        path.AddArc(r.Left,r.Bottom-d,d,d,90,90);
        path.CloseFigure();
        return path;
    }

    void PaintBanner(object sender, PaintEventArgs e) {
        var g = e.Graphics;
        int w = banner.Width, h = banner.Height;
        if (w <= 1 || h <= 1) return;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        if (!HighContrast) {
            using (var shade = new LinearGradientBrush(banner.ClientRectangle, Color.FromArgb(251,249,253), Color.FromArgb(233,224,245), 8f))
                g.FillRectangle(shade,banner.ClientRectangle);
        }
        using (var p = new Pen(Rule,scale)) g.DrawLine(p,0,h-1,w,h-1);
        using (var p = new Pen(HighContrast ? Ink : Color.FromArgb(193,179,210),scale))
            g.DrawLine(p,wordmark.Right+Px(4),version.Top+Px(6),wordmark.Right+Px(4),version.Bottom-Px(6));
        bool small = viewport.Width < Px(585);
        int size = small ? Px(47) : Px(125);
        int x = w - size - Px(small ? 21 : 47), y = small ? wordmark.Top-Px(9) : (h-size)/2;
        if (!small && !HighContrast) {
            // Light contour lines frame the mark without competing with the copy.
            for (int i=0; i<12; ++i) {
                using (var p = new Pen(Color.FromArgb(25 - i,111,72,148),scale))
                    g.DrawBezier(p,w-Px(260),h+Px(22+i*3), w-Px(130),h-Px(95-i*7),
                        w-Px(69+i*6),h+Px(43-i*2), w+Px(25),h-Px(112-i*5));
            }
        }
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.DrawImage(mark,new Rectangle(x,y,size,size));
    }

    void PaintPath(object sender, PaintEventArgs e) {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        using (var path = Rounded(new RectangleF(scale,scale,pathField.Width-2*scale,pathField.Height-2*scale),Px(8)))
        using (var pen = new Pen(directory.Focused ? Accent : HighContrast ? Ink : Color.FromArgb(188,181,198),
            scale * (directory.Focused ? 2f : 1f))) g.DrawPath(pen,path);
    }

    void PaintDetails(object sender, PaintEventArgs e) {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        using (var line = new Pen(Rule,scale)) g.DrawLine(line,0,footerY,sheet.Width,footerY);
        if (page == Page.Installing) {
            var bar = new RectangleF(first.Left, first.Bottom + Px(13), percent.Right-first.Left, Px(8));
            using (var track = Rounded(bar,Px(4)))
            using (var brush = new SolidBrush(Rule)) g.FillPath(brush,track);
            bar.Width *= amount / 100f;
            if (bar.Width > 0) using (var fill = Rounded(bar,Px(4)))
            using (var brush = new SolidBrush(Accent)) g.FillPath(brush,fill);
        } else if (page != Page.Options) {
            PaintSymbol(g,first, page == Page.Done ? 3 : existing ? 1 : 0);
            PaintSymbol(g,second, page == Page.Done ? 4 : existing ? 2 : 1);
        }
    }

    void PaintSymbol(Graphics g, Label label, int symbol) {
        var saved = g.Save();
        g.TranslateTransform(label.Left-Px(57),label.Top+Px(2));
        g.ScaleTransform(scale,scale);
        using (var box = Rounded(new RectangleF(0,0,42,42),12))
        using (var brush = new SolidBrush(HighContrast ? Paper : Color.FromArgb(246,242,250))) g.FillPath(brush,box);
        using (var pen = new Pen(HighContrast ? Ink : Accent,1.8f) { LineJoin=LineJoin.Round, StartCap=LineCap.Round, EndCap=LineCap.Round }) {
            if (symbol == 0) {
                using (var screen = Rounded(new RectangleF(10,12,22,15),3)) g.DrawPath(pen,screen);
                g.DrawLine(pen,21,27,21,30); g.DrawLine(pen,16,30,26,30);
                g.DrawLines(pen,new[]{new Point(14,20),new Point(17,20),new Point(19,17),new Point(22,23),new Point(24,20),new Point(28,20)});
            } else if (symbol == 1) {
                using (var folder = Rounded(new RectangleF(12,19,18,12),2)) g.DrawPath(pen,folder);
                g.DrawArc(pen,16,11,10,10,180,180); g.DrawLine(pen,16,16,16,19); g.DrawLine(pen,26,16,26,19);
                g.DrawLine(pen,21,24,21,26);
            } else if (symbol == 4) {
                using (var frame = Rounded(new RectangleF(10,12,22,18),3)) g.DrawPath(pen,frame);
                g.DrawLine(pen,10,18,32,18); g.DrawLine(pen,17,18,17,30);
            } else {
                g.DrawEllipse(pen,11,11,20,20);
                g.DrawLines(pen,new[]{new Point(16,21),new Point(20,25),new Point(26,18)});
            }
        }
        g.Restore(saved);
    }

    sealed class Command : Button {
        internal bool Primary, Quiet;
        internal float ScaleFactor = 1;
        bool hover, pressed;
        internal Command() {
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            Cursor = Cursors.Hand;
            UseMnemonic = false;
            DoubleBuffered = true;
        }
        protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); hover = true; Invalidate(); }
        protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); hover = pressed = false; Invalidate(); }
        protected override void OnMouseDown(MouseEventArgs e) { base.OnMouseDown(e); pressed = true; Invalidate(); }
        protected override void OnMouseUp(MouseEventArgs e) { base.OnMouseUp(e); pressed = false; Invalidate(); }
        protected override void OnPaint(PaintEventArgs e) {
            var g = e.Graphics;
            float k = ScaleFactor;
            if (HighContrast) { base.OnPaint(e); return; }
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Color bg = Primary ? pressed ? Color.FromArgb(65,40,89) : hover ? Color.FromArgb(82,51,110) : Accent
                : pressed ? Rule : hover ? Color.FromArgb(246,242,250) : Paper;
            Color fg = Enabled ? Primary ? Paper : Ink : SystemColors.GrayText;
            using (var shape = Rounded(new RectangleF(k,k,Width-2*k,Height-2*k),9*k))
            using (var brush = new SolidBrush(bg))
            using (var line = new Pen(Color.FromArgb(201,193,211),k)) {
                g.FillPath(brush,shape);
                if (!Primary && !Quiet) g.DrawPath(line,shape);
            }
            int gap = Primary && Width > TextRenderer.MeasureText(Text,Font).Width + 32*k ? (int)(22*k) : 0;
            var bounds = new Rectangle(0,0,Width-gap,Height);
            TextRenderer.DrawText(g,Text,Font,bounds,fg,TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
            if (gap != 0) using (var arrow = new Pen(fg,1.65f*k) { StartCap=LineCap.Round, EndCap=LineCap.Round }) {
                float right=Width-19*k, mid=Height/2f;
                g.DrawLine(arrow,right-12*k,mid,right,mid);
                g.DrawLine(arrow,right-5*k,mid-5*k,right,mid);
                g.DrawLine(arrow,right-5*k,mid+5*k,right,mid);
            }
            if (Focused && ShowFocusCues)
                using (var outline = Rounded(new RectangleF(4*k,4*k,Width-8*k,Height-8*k),6*k))
                using (var pen = new Pen(fg,k) { DashStyle=DashStyle.Dot }) g.DrawPath(pen,outline);
        }
    }
}
