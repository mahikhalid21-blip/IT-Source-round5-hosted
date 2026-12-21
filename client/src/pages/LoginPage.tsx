import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Lock, User, Eye, EyeOff, ArrowRight, Shield, Zap, LayoutDashboard } from "lucide-react";
import { useLocation } from "wouter";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { refreshCurrentUser, useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import logoImage from "@/assets/logo-on-dark.png";

function getHomeRouteForRole(user: any): string {
  if (user.isEngineer || user.role === "engineer") {
    return "/engineer";
  }
  if (user.isSystemAdmin) {
    return "/admin";
  }
  if (user.role === "client_viewer") {
    return "/portal/dashboard";
  }
  if (user.role === "maintenance_manager") {
    return "/app/maintenance-dashboard";
  }
  if (user.role === "admin" || user.role === "manager") {
    return "/tenant/dashboard";
  }
  return "/employee";
}

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { t, i18n } = useTranslation();
  const currentUser = useCurrentUser();
  const isArabic = i18n.language === 'ar';

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  useEffect(() => {
    if (currentUser && currentUser.id) {
      const homeRoute = getHomeRouteForRole(currentUser);
      setLocation(homeRoute);
    }
  }, [currentUser, setLocation]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!username.trim()) {
      setError(t('auth.usernameRequired'));
      return;
    }
    if (!password || password.length < 4) {
      setError(t('auth.passwordMinLength'));
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await api.auth.login(username.trim(), password, rememberMe);
      const user = result.user;
      
      // Save user to localStorage and refresh state
      localStorage.setItem("currentUser", JSON.stringify(user));
      refreshCurrentUser();
      
      toast({
        title: t('auth.welcomeBack'),
        description: t('auth.signedInAs', { name: user.name }),
      });
      
      const homeRoute = getHomeRouteForRole(user);
      setLocation(homeRoute);
    } catch (err: any) {
      // Always show generic error to prevent user enumeration
      if (err?.status === 429) {
        setError(isArabic ? 'محاولات كثيرة جداً. يرجى المحاولة لاحقاً.' : 'Too many login attempts. Please try again later.');
      } else {
        setError(t('auth.invalidCredentials'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary via-primary/90 to-primary/80 relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-1/4 -left-20 w-96 h-96 bg-white/5 rounded-full blur-3xl"></div>
          <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-white/10 rounded-full blur-3xl"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-white/5 rounded-full blur-3xl"></div>
        </div>
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"%3E%3Cg fill="none" fill-rule="evenodd"%3E%3Cg fill="%23ffffff" fill-opacity="1"%3E%3Cpath d="M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z"/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")'}}></div>
        
        <div className="relative z-10 flex flex-col justify-center items-center w-full p-12">
          <div className="bg-white/10 backdrop-blur-sm p-6 rounded-3xl mb-8 shadow-2xl ring-1 ring-white/20">
            <img src={logoImage} alt="IT Pulse" className="w-28 h-28" />
          </div>
          
          <h1 className="text-5xl font-heading font-bold text-white mb-3 tracking-tight">IT Pulse - Management System</h1>
          <p className="text-lg text-white/80 text-center max-w-md mb-2">
            {t('app.tagline')}
          </p>
          <p className="text-sm text-white/60 mb-12">{isArabic ? 'مشروع تخرج ببيانات وهمية فقط' : 'Graduation project, synthetic data only'}</p>
          
          <p className="text-xs text-white/70 mb-4">{isArabic ? 'أرقام توضيحية للعرض، وليست إحصائيات تشغيل حقيقي.' : 'Illustrative demo figures, not production statistics.'}</p>
          <div className="grid grid-cols-3 gap-6 mb-16">
            <div className="text-center bg-white/10 backdrop-blur-sm rounded-2xl p-5 ring-1 ring-white/10">
              <div className="text-4xl font-bold text-white mb-1">150+</div>
              <div className="text-white/70 text-sm font-medium">{t('app.companiesCount')}</div>
            </div>
            <div className="text-center bg-white/10 backdrop-blur-sm rounded-2xl p-5 ring-1 ring-white/10">
              <div className="text-4xl font-bold text-white mb-1">10K+</div>
              <div className="text-white/70 text-sm font-medium">{t('app.assetsCount')}</div>
            </div>
            <div className="text-center bg-white/10 backdrop-blur-sm rounded-2xl p-5 ring-1 ring-white/10">
              <div className="text-4xl font-bold text-white mb-1">99.9%</div>
              <div className="text-white/70 text-sm font-medium">{t('app.uptime')}</div>
            </div>
          </div>
          
          <div className="space-y-4 max-w-sm">
            <div className="flex items-center gap-4 text-white/80">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                <Shield size={20} className="text-white" />
              </div>
              <span className="text-sm">{isArabic ? 'إدارة التذاكر والأصول' : 'Ticket and asset management'}</span>
            </div>
            <div className="flex items-center gap-4 text-white/80">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                <Zap size={20} className="text-white" />
              </div>
              <span className="text-sm">{isArabic ? 'التكاملات الخارجية مقفولة افتراضيا' : 'External integrations disabled by default'}</span>
            </div>
            <div className="flex items-center gap-4 text-white/80">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                <LayoutDashboard size={20} className="text-white" />
              </div>
              <span className="text-sm">{isArabic ? 'لوحات عرض حسب دور المستخدم' : 'Role-specific dashboards'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex flex-col justify-center items-center min-h-screen p-6 py-16 md:p-8 bg-slate-50 dark:bg-slate-900">
        <div className="absolute top-4 right-4 rtl:right-auto rtl:left-4">
          <LanguageSwitcher />
        </div>
        <div className="w-full max-w-lg">
          <div className="lg:hidden flex flex-col items-center mb-6">
            <img src={logoImage} alt="IT Pulse" className="w-16 h-16 mb-3" />
            <h1 className="text-xl font-heading font-bold text-slate-900 dark:text-white">{t('app.name')}</h1>
          </div>

          <Card className="border-0 shadow-xl bg-white dark:bg-slate-800">
            <CardHeader className="text-center pb-2">
              <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center mb-3 shadow-lg">
                <User className="w-8 h-8 text-white" />
              </div>
              <CardTitle className="text-2xl font-bold text-slate-900 dark:text-white">
                {t('auth.login')}
              </CardTitle>
              <CardDescription className="text-slate-500 dark:text-slate-400">
                {t('auth.loginToAccount')}
                <span className="block mt-2 text-xs">{isArabic ? 'نسخة عرض ببيانات وهمية. استخدم حسابك المصرح به.' : 'Synthetic-data demo. Use your assigned private account.'}</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleLogin} className="space-y-4">
                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-lg text-sm" data-testid="error-message">
                    {error}
                  </div>
                )}
                
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-slate-700 dark:text-slate-300">{t('auth.username')}</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-5 w-5 text-slate-400 rtl:left-auto rtl:right-3" />
                    <Input 
                      id="username" 
                      data-testid="input-username"
                      placeholder={t('auth.username')}
                      className="pl-11 rtl:pl-3 rtl:pr-11 h-12 bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600 focus:border-primary focus:ring-2 focus:ring-primary/20" 
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                      }}
                      disabled={loading}
                      autoComplete="username"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-slate-700 dark:text-slate-300">{t('auth.password')}</Label>
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={() => toast({ title: t('auth.forgotPassword'), description: t('auth.contactAdmin') })}
                      data-testid="link-forgot-password"
                    >
                      {t('auth.forgotPassword')}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-5 w-5 text-slate-400 rtl:left-auto rtl:right-3" />
                    <Input 
                      id="password" 
                      data-testid="input-password"
                      style={{ paddingInlineStart: "2.75rem", paddingInlineEnd: "2.75rem" }}
                      type={showPassword ? "text" : "password"}
                      placeholder={t('auth.password')}
                      className="pl-11 pr-11 rtl:pl-11 rtl:pr-11 h-12 bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600 focus:border-primary focus:ring-2 focus:ring-primary/20" 
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                      }}
                      disabled={loading}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="absolute right-1 top-0.5 w-11 h-11 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rtl:right-auto rtl:left-1"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? (isArabic ? "إخفاء كلمة المرور" : "Hide password") : (isArabic ? "إظهار كلمة المرور" : "Show password")}
                      data-testid="btn-toggle-password"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Checkbox 
                    id="rememberMe"
                    className="h-4 w-4 shrink-0"
                    style={{ minWidth: "1rem", minHeight: "1rem", width: "1rem", height: "1rem" }}
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(checked === true)}
                    data-testid="checkbox-remember-me"
                  />
                  <Label 
                    htmlFor="rememberMe" 
                    className="text-sm text-slate-600 dark:text-slate-400 cursor-pointer py-3"
                  >
                    {isArabic ? 'تذكرني لمدة 30 يوم' : 'Remember me for 30 days'}
                  </Label>
                </div>

                <Button 
                  type="submit" 
                  data-testid="button-login"
                  className="w-full bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary text-white h-12 font-medium text-base gap-2 shadow-lg shadow-primary/25 transition-all duration-200" 
                  disabled={loading}
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {t('auth.signingIn')}
                    </span>
                  ) : (
                    <>
                      {t('auth.signIn')}
                      <ArrowRight size={18} className="rtl:rotate-180" />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-6">
            {new Date().getFullYear()} {t('app.copyright')}. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
