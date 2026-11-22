import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { refreshCurrentUser } from "@/hooks/useCurrentUser";
import logo from "@/assets/logo.png";

export default function LandingPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const { user } = await api.auth.login(username, password);
      localStorage.setItem("currentUser", JSON.stringify(user));
      refreshCurrentUser();
      
      toast({
        title: "Welcome Back",
        description: `Logged in as ${user.name}`,
      });

      if (user.isEngineer) {
        setLocation("/engineer");
      } else if (user.isSystemAdmin) {
        setLocation("/admin");
      } else if (user.role === "client_viewer") {
        setLocation("/portal/dashboard");
      } else if (user.role === "admin" || user.role === "manager") {
        setLocation("/tenant/dashboard");
      } else {
        setLocation("/employee");
      }
    } catch (error: any) {
      toast({
        title: "Login Failed",
        description: error.message || "Invalid credentials",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-sm card-odoo">
        <CardHeader className="text-center pb-2">
          <div className="flex flex-col items-center gap-3 mb-2">
            <img src={logo} alt="IT Source" className="w-14 h-14 rounded-xl shadow-sm" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">IT Source - Management System</h1>
          </div>
          <p className="text-sm text-muted-foreground">Login to your account</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                data-testid="input-username"
                type="text"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                data-testid="input-password"
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <Button 
              type="submit" 
              className="w-full" 
              disabled={isLoading}
              data-testid="button-login"
            >
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Login
            </Button>
          </form>
          <div className="mt-4 text-center">
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-primary hover:underline"
              onClick={() => setLocation("/setup")}
            >
              First time? Set up admin account
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
