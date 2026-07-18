import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuth, TokenPair } from "@/lib/auth";
import { AxiosError } from "axios";
import { useNavigate, Navigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import http from "@/lib/http";

const Login = () => {
  const { authenticate, status } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (status === "loading") {
    return <div className="min-h-screen bg-background" />;
  }

  if (status === "authenticated") {
    return <Navigate to="/admin" replace />;
  }

  const loginMutation = useMutation<TokenPair, AxiosError<{ error: string }>, void>({
    mutationFn: async () => {
      const { data } = await http.post<TokenPair>("/auth/login", { email, password });
      return data;
    },
    onSuccess: (data) => {
      authenticate(data);
      navigate("/admin");
    },
  });

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm animate-fade-in">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-serif font-semibold text-foreground">
            Admin
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to continue
          </p>
        </div>

        <form onSubmit={(e) => {
          e.preventDefault();
          loginMutation.mutate();
        }} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              className="h-11 bg-card border-border"
              placeholder="admin@example.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-11 bg-card border-border"
              placeholder="••••••••"
            />
          </div>

          {loginMutation.isError && (
            <p className="text-sm text-destructive animate-fade-in">
              {loginMutation.error?.response?.data?.error || "Login failed"}
            </p>
          )}

          <Button
            type="submit"
            className="w-full h-11"
            disabled={loginMutation.isPending}
          >
            {loginMutation.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default Login;
