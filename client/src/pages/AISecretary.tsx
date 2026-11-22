import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  Bot,
  Send,
  Loader2,
  Mail,
  Upload,
  Trash2,
  Download,
  FileText,
  BrainCircuit,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Paperclip,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/useCurrentUser";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface FileItem {
  key: string;
  name: string;
  size: number;
  contentType: string;
  updated: string | null;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString();
}

export default function AISecretary() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const isAdmin = currentUser?.isSystemAdmin || currentUser?.role === "admin";

  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Email state
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "success" | "error">("idle");

  // File state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Scroll chat to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Load files list
  const { data: files = [], isLoading: isFilesLoading, refetch: refetchFiles } = useQuery<FileItem[]>({
    queryKey: ["/api/secretary/files"],
    queryFn: async () => {
      const res = await fetch("/api/secretary/files", { credentials: "include" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to load files");
      }
      return res.json();
    },
    retry: false,
  });

  // Send chat message
  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || isChatLoading) return;

    setChatInput("");
    const newMessages: Message[] = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setIsChatLoading(true);

    try {
      const res = await fetch("/api/secretary/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          messages: newMessages,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to get response");
      }

      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.message }]);
    } catch (error: any) {
      toast({ title: "AI Error", description: error.message, variant: "destructive" });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Sorry, I encountered an error. Please try again." },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Use AI draft in email
  const handleUseDraft = () => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
    if (!lastAssistant) return;

    const content = lastAssistant.content;
    // Try to extract subject line
    const subjectMatch = content.match(/subject[:\s]+([^\n]+)/i);
    if (subjectMatch) {
      setEmailSubject(subjectMatch[1].trim().replace(/^\*+|\*+$/g, "").trim());
    }
    // Use the whole content as body
    setEmailBody(content);
    toast({ title: "Draft loaded", description: "AI draft has been loaded into the email composer." });
  };

  // Send email
  const handleEmailSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailTo || !emailSubject || !emailBody) {
      toast({ title: "Missing fields", description: "Please fill in all email fields.", variant: "destructive" });
      return;
    }

    setEmailStatus("sending");
    try {
      const htmlBody = emailBody
        .split("\n")
        .map((line) => `<p>${line}</p>`)
        .join("");

      const res = await fetch("/api/secretary/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ to: emailTo, subject: emailSubject, html: htmlBody }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to send email");
      }

      setEmailStatus("success");
      toast({ title: "Email sent", description: `Email sent to ${emailTo}` });
      setTimeout(() => setEmailStatus("idle"), 3000);
    } catch (error: any) {
      setEmailStatus("error");
      toast({ title: "Email failed", description: error.message, variant: "destructive" });
      setTimeout(() => setEmailStatus("idle"), 3000);
    }
  };

  // Upload file
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      // Step 1: Get presigned URL
      const urlRes = await fetch("/api/secretary/files/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: file.name, contentType: file.type }),
      });

      if (!urlRes.ok) {
        const err = await urlRes.json();
        throw new Error(err.error || "Failed to get upload URL");
      }

      const { uploadURL } = await urlRes.json();

      // Step 2: Upload file directly to storage
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error("Failed to upload file to storage");
      }

      await refetchFiles();
      toast({ title: "File uploaded", description: `${file.name} uploaded successfully.` });
    } catch (error: any) {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Delete file
  const handleFileDelete = async (key: string, name: string) => {
    try {
      const encodedKey = encodeURIComponent(key.replace(/^\//, ""));
      const res = await fetch(`/api/secretary/files/${encodedKey}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to delete file");
      }

      await refetchFiles();
      toast({ title: "File deleted", description: `${name} has been deleted.` });
    } catch (error: any) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    }
  };

  // Download file
  const handleFileDownload = async (key: string, name: string) => {
    try {
      const encodedKey = encodeURIComponent(key.replace(/^\//, ""));
      const res = await fetch(`/api/secretary/files/download/${encodedKey}`, {
        credentials: "include",
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to get download URL");
      }

      const { downloadURL } = await res.json();
      const link = document.createElement("a");
      link.href = downloadURL;
      link.download = name;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    } catch (error: any) {
      toast({ title: "Download failed", description: error.message, variant: "destructive" });
    }
  };

  const suggestedPrompts = [
    "Draft a meeting follow-up email",
    "Create a daily briefing template",
    "Help me prioritize my tasks with the Eisenhower Matrix",
    "Write a meeting agenda for a project kickoff",
    "Draft a polite follow-up email after no response",
  ];

  return (
    <DashboardLayout isAdmin={isAdmin}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10">
            <BrainCircuit className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">AI Secretary</h1>
            <p className="text-sm text-muted-foreground">
              Your intelligent productivity assistant — draft emails, manage files, and stay organized.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Panel 1: AI Chat */}
          <Card className="flex flex-col h-[600px]">
            <CardHeader className="flex-shrink-0 pb-3 border-b">
              <CardTitle className="text-base flex items-center gap-2">
                <Bot className="h-4 w-4 text-primary" />
                AI Chat
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col p-0 min-h-0">
              <ScrollArea className="flex-1 px-4" ref={scrollRef}>
                <div className="py-4 space-y-4">
                  {messages.length === 0 && (
                    <div className="space-y-4">
                      <div className="text-center py-4 text-muted-foreground">
                        <Bot className="h-10 w-10 mx-auto mb-3 opacity-40" />
                        <p className="text-sm font-medium">Your AI Secretary is ready</p>
                        <p className="text-xs mt-1 opacity-70">
                          Ask me to draft emails, create agendas, or prioritize your tasks.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-muted-foreground px-1">Suggested prompts:</p>
                        {suggestedPrompts.map((prompt, i) => (
                          <button
                            key={i}
                            onClick={() => setChatInput(prompt)}
                            className="w-full text-left text-xs px-3 py-2 rounded-lg border border-border/50 hover:bg-muted/70 transition-colors text-muted-foreground hover:text-foreground"
                            data-testid={`button-suggested-prompt-${i}`}
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {messages.map((message, index) => (
                    <div
                      key={index}
                      className={cn(
                        "flex gap-2",
                        message.role === "user" ? "justify-end" : "justify-start"
                      )}
                    >
                      {message.role === "assistant" && (
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center mt-1">
                          <Bot className="h-3.5 w-3.5 text-primary" />
                        </div>
                      )}
                      <div
                        className={cn(
                          "rounded-xl px-3 py-2 max-w-[88%] text-sm",
                          message.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        )}
                        data-testid={`message-${message.role}-${index}`}
                      >
                        <p className="whitespace-pre-wrap">{message.content}</p>
                      </div>
                    </div>
                  ))}
                  {isChatLoading && (
                    <div className="flex gap-2 justify-start">
                      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bot className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <div className="rounded-xl px-3 py-2 bg-muted">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
              {messages.length > 0 && (
                <div className="px-4 pb-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs h-8"
                    onClick={handleUseDraft}
                    data-testid="button-use-draft"
                  >
                    <Mail className="h-3 w-3 mr-1" />
                    Use last AI draft in Email Composer
                  </Button>
                </div>
              )}
              <form onSubmit={handleChatSubmit} className="flex-shrink-0 p-4 border-t">
                <div className="flex gap-2">
                  <Input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask your AI Secretary..."
                    disabled={isChatLoading}
                    className="flex-1 text-sm"
                    data-testid="input-chat"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={isChatLoading || !chatInput.trim()}
                    data-testid="button-send-chat"
                  >
                    {isChatLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Panel 2: Email Composer */}
          <Card className="flex flex-col h-[600px]">
            <CardHeader className="flex-shrink-0 pb-3 border-b">
              <CardTitle className="text-base flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                Email Composer
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto">
              <form onSubmit={handleEmailSend} className="flex flex-col gap-4 flex-1">
                <div className="space-y-1.5">
                  <Label htmlFor="email-to" className="text-xs font-medium">
                    To
                  </Label>
                  <Input
                    id="email-to"
                    type="email"
                    placeholder="recipient@example.com"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    className="text-sm"
                    data-testid="input-email-to"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email-subject" className="text-xs font-medium">
                    Subject
                  </Label>
                  <Input
                    id="email-subject"
                    placeholder="Email subject"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="text-sm"
                    data-testid="input-email-subject"
                  />
                </div>
                <div className="space-y-1.5 flex-1 flex flex-col">
                  <Label htmlFor="email-body" className="text-xs font-medium">
                    Body
                  </Label>
                  <Textarea
                    id="email-body"
                    placeholder="Write your email here, or use the AI chat to draft one and click 'Use last AI draft'..."
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    className="flex-1 resize-none text-sm min-h-[200px]"
                    data-testid="textarea-email-body"
                  />
                </div>
                <div className="space-y-2">
                  {emailStatus === "success" && (
                    <div className="flex items-center gap-2 text-sm text-green-600 bg-green-50 dark:bg-green-950/30 px-3 py-2 rounded-lg" data-testid="status-email-success">
                      <CheckCircle2 className="h-4 w-4" />
                      Email sent successfully!
                    </div>
                  )}
                  {emailStatus === "error" && (
                    <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg" data-testid="status-email-error">
                      <AlertCircle className="h-4 w-4" />
                      Failed to send email. Please try again.
                    </div>
                  )}
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={emailStatus === "sending" || !emailTo || !emailSubject || !emailBody}
                    data-testid="button-send-email"
                  >
                    {emailStatus === "sending" ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" />
                        Send Email
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Panel 3: File Manager */}
          <Card className="flex flex-col h-[600px]">
            <CardHeader className="flex-shrink-0 pb-3 border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Paperclip className="h-4 w-4 text-primary" />
                  File Manager
                </CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => refetchFiles()}
                  data-testid="button-refresh-files"
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col p-4 gap-4 min-h-0">
              {/* Upload Zone */}
              <div
                className="border-2 border-dashed border-border/60 rounded-xl p-4 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
                onClick={() => fileInputRef.current?.click()}
                data-testid="dropzone-upload"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileUpload}
                  data-testid="input-file-upload"
                />
                {isUploading ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="h-6 w-6 text-primary animate-spin" />
                    <p className="text-xs text-muted-foreground">Uploading...</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Upload className="h-6 w-6 text-muted-foreground/60" />
                    <p className="text-xs font-medium">Click to upload a file</p>
                    <p className="text-xs text-muted-foreground">Any file type supported</p>
                  </div>
                )}
              </div>

              {/* File List */}
              <ScrollArea className="flex-1">
                <div className="space-y-2">
                  {isFilesLoading && (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  )}
                  {!isFilesLoading && files.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">No files yet</p>
                      <p className="text-xs mt-1 opacity-70">Upload files to get started</p>
                    </div>
                  )}
                  {files.map((file, index) => (
                    <div
                      key={file.key}
                      className="flex items-center gap-2 p-2.5 rounded-lg border border-border/50 bg-card hover:bg-muted/30 transition-colors"
                      data-testid={`file-item-${index}`}
                    >
                      <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate" data-testid={`file-name-${index}`}>{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatBytes(file.size)} · {formatDate(file.updated)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleFileDownload(file.key, file.name)}
                          data-testid={`button-download-file-${index}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleFileDelete(file.key, file.name)}
                          data-testid={`button-delete-file-${index}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>

              {files.length > 0 && (
                <div className="flex-shrink-0">
                  <Separator className="mb-2" />
                  <p className="text-xs text-muted-foreground text-center">
                    {files.length} file{files.length !== 1 ? "s" : ""} · AI can reference these files
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}
