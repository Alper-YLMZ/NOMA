// Reproducible vector exports with Windows WPF. No raster upscaling or font dependency.
using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Xml;
using System.Xml.Linq;

internal static class RenderBrand {
    static Color ColorOf(string value) { return (Color)ColorConverter.ConvertFromString(value); }
    static byte[] Render(string path, int size) {
        XDocument doc;
        using(var reader=XmlReader.Create(path,new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null})) doc=XDocument.Load(reader);
        XNamespace ns="http://www.w3.org/2000/svg";
        string[] box=doc.Root.Attribute("viewBox").Value.Split(' ');
        double width=Double.Parse(box[2],System.Globalization.CultureInfo.InvariantCulture),height=Double.Parse(box[3],System.Globalization.CultureInfo.InvariantCulture);
        var gradients=new Dictionary<string,Brush>();
        foreach(var g in doc.Descendants(ns+"linearGradient")) {
            var brush=new LinearGradientBrush();
            brush.StartPoint=new Point(Double.Parse(g.Attribute("x1").Value,System.Globalization.CultureInfo.InvariantCulture),Double.Parse(g.Attribute("y1").Value,System.Globalization.CultureInfo.InvariantCulture));
            brush.EndPoint=new Point(Double.Parse(g.Attribute("x2").Value,System.Globalization.CultureInfo.InvariantCulture),Double.Parse(g.Attribute("y2").Value,System.Globalization.CultureInfo.InvariantCulture));
            foreach(var stop in g.Elements(ns+"stop")) brush.GradientStops.Add(new GradientStop(ColorOf(stop.Attribute("stop-color").Value),Double.Parse(stop.Attribute("offset").Value,System.Globalization.CultureInfo.InvariantCulture)));
            gradients.Add(g.Attribute("id").Value,brush);
        }
        var visual=new DrawingVisual();
        using(var dc=visual.RenderOpen()) {
            double scale=size/Math.Max(width,height);
            dc.PushTransform(new TranslateTransform((size-width*scale)/2,(size-height*scale)/2));
            dc.PushTransform(new ScaleTransform(scale,scale));
            foreach(var shape in doc.Descendants(ns+"path")) {
                string fill=shape.Attribute("fill").Value;
                Brush brush=fill.StartsWith("url(#")?gradients[fill.Substring(5,fill.Length-6)]:new SolidColorBrush(ColorOf(fill));
                dc.DrawGeometry(brush,null,Geometry.Parse(shape.Attribute("d").Value));
            }
        }
        var image=new RenderTargetBitmap(size,size,96,96,PixelFormats.Pbgra32);image.Render(visual);
        var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(image));
        using(var stream=new MemoryStream()){png.Save(stream);return stream.ToArray();}
    }
    [STAThread] static void Main(string[] args) {
        string assets=Path.GetFullPath(args[0]);
        foreach(int size in new[]{128,256,512,1024,2048,4096}) File.WriteAllBytes(Path.Combine(assets,"noma-mark-"+size+".png"),Render(Path.Combine(assets,"noma-mark.svg"),size));
        File.WriteAllBytes(Path.Combine(assets,"noma-mark.png"),Render(Path.Combine(assets,"noma-mark.svg"),256));
        int[] sizes={16,20,24,32,40,48,64,128,256};
        var frames=sizes.Select(size=>Render(Path.Combine(assets,size<=32?"noma-symbol-small.svg":"noma-mark.svg"),size)).ToArray();
        using(var writer=new BinaryWriter(File.Create(Path.Combine(assets,"noma.ico")))) {
            writer.Write((ushort)0);writer.Write((ushort)1);writer.Write((ushort)sizes.Length);
            int offset=6+16*sizes.Length;
            for(int i=0;i<sizes.Length;i++){writer.Write((byte)(sizes[i]==256?0:sizes[i]));writer.Write((byte)(sizes[i]==256?0:sizes[i]));writer.Write((byte)0);writer.Write((byte)0);writer.Write((ushort)1);writer.Write((ushort)32);writer.Write(frames[i].Length);writer.Write(offset);offset+=frames[i].Length;}
            foreach(byte[] frame in frames)writer.Write(frame);
        }
        Console.WriteLine("Vector PNG exports and nine-resolution ICO generated.");
    }
}
