// Optional, stateless Windows OCR worker. Input is a bounded plane of pixels over stdin.
// No file paths, network or commands are accepted. Failure leaves image inference available.
using System;
using System.IO;
using System.Text;
using Windows.Storage.Streams;
using Windows.Foundation;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;

internal static class LocalOcr
{
    [MTAThread]
    private static int Main()
    {
        try
        {
            using (var stream = new BinaryReader(Console.OpenStandardInput()))
            {
                int w = stream.ReadInt32();
                int h = stream.ReadInt32();
                if (w < 1 || h < 1 || w > 2048 || h > 2048) return 2;
                byte[] gray = stream.ReadBytes(w * h);
                if (gray.Length != w * h) return 2;
                var engine = OcrEngine.TryCreateFromUserProfileLanguages();
                if (engine == null) return 3;
                using (var image = new SoftwareBitmap(BitmapPixelFormat.Gray8, w, h))
                {
                    using (var buffer = new DataWriter())
                    {
                        buffer.WriteBytes(gray);
                        image.CopyFromBuffer(buffer.DetachBuffer());
                    }
                    var read = engine.RecognizeAsync(image);
                    for (int tick = 0; read.Status == AsyncStatus.Started && tick < 200; ++tick)
                        System.Threading.Thread.Sleep(20);
                    if (read.Status != AsyncStatus.Completed) return 4;
                    var text = read.GetResults().Text.Trim();
                    if (text.Length > 1000) text = text.Substring(0, 1000);
                    var bytes = Encoding.UTF8.GetBytes(text);
                    Console.OpenStandardOutput().Write(bytes, 0, bytes.Length);
                }
            }
            return 0;
        }
        catch (Exception) { return 1; }
    }
}
