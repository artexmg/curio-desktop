using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

// Classic Outlook exposes a local COM server. Keep the draft off the command
// line, and let Mimati offer its manual fallback if Outlook is unavailable.
internal static class Mail
{
    private const int Limit = 1024 * 1024;
    private static readonly Encoding Utf8 = new UTF8Encoding(false, true);

    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            if (args.Length != 1) return 1;
            if (args[0] == "--self-test") return SelfTest();
            if (args[0] != "--draft") return 1;
            var draft = ReadDraft(Console.OpenStandardInput());
            if (!File.Exists(draft["file"])) return 1;
            var outlook = Type.GetTypeFromProgID("Outlook.Application", false);
            if (outlook == null) return 2;
            DisplayDraft(Activator.CreateInstance(outlook), draft);
            return 0;
        }
        catch (Exception)
        {
            // Exceptions can include private paths, titles or parts of the preview.
            return 1;
        }
    }

    private static Dictionary<string, string> ReadDraft(Stream input)
    {
        var buffer = new char[Limit + 1];
        int length;
        using (var reader = new StreamReader(input, Utf8, false))
            length = reader.ReadBlock(buffer, 0, buffer.Length);
        if (length > Limit) throw new InvalidDataException();
        var json = new JavaScriptSerializer { MaxJsonLength = Limit, RecursionLimit = 4 };
        var data = json.DeserializeObject(new string(buffer, 0, length)) as Dictionary<string, object>;
        if (data == null || data.Count != 4) throw new InvalidDataException();
        var draft = new Dictionary<string, string>();
        foreach (string name in new[] { "subject", "html", "text", "file" })
        {
            object value;
            if (!data.TryGetValue(name, out value) || !(value is string) ||
                String.IsNullOrWhiteSpace((string)value) || ((string)value).Contains("\0"))
                throw new InvalidDataException();
            draft[name] = (string)value;
        }
        if (draft["subject"].Length > 255 || Regex.IsMatch(draft["subject"], @"[\r\n]"))
            throw new InvalidDataException();
        string path = draft["file"];
        if (!Regex.IsMatch(path, @"^[A-Za-z]:\\(?:[^:\\]+\\)*share-drafts\\draft-[A-Za-z0-9]{6}\\[^:\\]+\.html\z")
            || Path.GetFullPath(path) != path) throw new InvalidDataException();
        return draft;
    }

    private static void DisplayDraft(dynamic outlook, Dictionary<string, string> draft)
    {
        // The trusted main process builds an escaped fragment from selected
        // fields. The full collection is only used for the by-value attachment.
        dynamic item = outlook.CreateItem(0); // olMailItem
        item.BodyFormat = 2; // olFormatHTML
        item.Subject = draft["subject"];
        item.HTMLBody = "<html><head><meta charset=\"utf-8\"></head><body>" +
                        draft["html"] + "</body></html>";
        item.Attachments.Add(draft["file"], 1); // olByValue
        item.Display(false);
    }

    // Exercise the same late-bound calls with no Office installation or user data.
    private sealed class FakeOutlook
    {
        public FakeOutlook CreateItem(int kind) { if (kind != 0) throw new Exception(); return this; }
        public int BodyFormat { get; set; }
        public string Subject { get; set; }
        public string HTMLBody { get; set; }
        public FakeOutlook Attachments { get { return this; } }
        public string FileName { get; private set; }
        public bool Displayed { get; private set; }
        public void Add(string path, int kind)
        {
            if (kind != 1 || FileName != null) throw new Exception();
            FileName = path;
        }
        public void Display(bool modal) { Displayed = !modal && FileName != null; }
    }

    private static int SelfTest()
    {
        const string title = "Colibr\u00ed & \"Arte\"";
        const string html = "<p dir=\"auto\">&lt;tag&gt; &amp; \ud83c\udfb6</p>";
        const string file = @"C:\Mimati\share-drafts\draft-a7F6yb\Rock & Roll.html";
        var json = new JavaScriptSerializer();
        var data = new { subject = title, html = html, text = "a\nb", file = file };
        var draft = ReadDraft(new MemoryStream(Utf8.GetBytes(json.Serialize(data))));
        var fake = new FakeOutlook();
        DisplayDraft(fake, draft);
        if (!fake.Displayed || fake.BodyFormat != 2 || fake.Subject != title || fake.FileName != file ||
            !fake.HTMLBody.Contains("<body>" + html + "</body>") || draft["text"] != "a\nb") return 1;
        foreach (string invalid in new[] { "{}", json.Serialize(data).Replace(".html", ".json"),
            json.Serialize(data).Replace("Colibr", "Colibr\\r\\n"), json.Serialize(data).Replace("share-drafts", "other") })
        {
            try { ReadDraft(new MemoryStream(Utf8.GetBytes(invalid))); return 1; }
            catch (InvalidDataException) { }
        }
        return 0;
    }
}
