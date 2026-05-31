import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useMutation } from "@tanstack/react-query";
import http from "@/lib/http";
import { toast } from "sonner";
import { Send, Bell } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { AxiosError } from "axios";

interface NotifyBody {
  userId: number;
  title: string;
  body: string;
}

interface NotifyResponse {
  message: string;
  count: number;
}

const Notifications = () => {
  const [userId, setUserId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sendToAll, setSendToAll] = useState(false);

  const notifyMutation = useMutation({
    mutationFn: async (data: NotifyBody) => {
      const response = await http.post<NotifyResponse>("/admin/notify", data);
      return response.data;
    },
    onSuccess: (data) => {
      toast.success(`${data.message} (${data.count} devices)`);
      if (!sendToAll) setUserId("");
      setTitle("");
      setBody("");
    },
    onError: (err: AxiosError<{ error: string }>) => {
      toast.error(err.response?.data?.error || "Failed to send notification");
    },
  });

  return (
    <div className="animate-fade-in max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-primary/10 rounded-lg">
          <Bell className="h-6 w-6 text-primary" />
        </div>
        <h1 className="text-2xl font-serif font-semibold text-foreground">
          Push Notifications
        </h1>
      </div>

      <Card className="zen-shadow">
        <CardHeader>
          <CardTitle className="text-lg">Send New Notification</CardTitle>
          <CardDescription>
            Broadcast a message to your app users via Expo Push API.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => {
            e.preventDefault();
            notifyMutation.mutate({
              userId: sendToAll ? 0 : Number(userId) || 0,
              title,
              body,
            });
          }} className="space-y-6">
            <div className="flex items-center space-x-2 py-2">
              <Checkbox
                id="sendToAll"
                checked={sendToAll}
                onCheckedChange={(checked) => setSendToAll(!!checked)}
              />
              <Label
                htmlFor="sendToAll"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Send to all users
              </Label>
            </div>

            {!sendToAll && (
              <div className="space-y-2">
                <Label
                  htmlFor="userId"
                  className="text-xs uppercase tracking-wider text-muted-foreground"
                >
                  User ID
                </Label>
                <Input
                  id="userId"
                  type="number"
                  placeholder="e.g. 123"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  required={!sendToAll}
                  className="bg-card"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label
                htmlFor="title"
                className="text-xs uppercase tracking-wider text-muted-foreground"
              >
                Notification Title
              </Label>
              <Input
                id="title"
                placeholder="What's new?"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="bg-card"
              />
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="body"
                className="text-xs uppercase tracking-wider text-muted-foreground"
              >
                Message Body
              </Label>
              <Textarea
                id="body"
                placeholder="Write your message here..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                className="min-h-[120px] bg-card"
              />
            </div>

            <Button type="submit" disabled={notifyMutation.isPending} className="w-full gap-2">
              <Send className="h-4 w-4" />
              {notifyMutation.isPending ? "Sending..." : "Send Notification"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Notifications;
