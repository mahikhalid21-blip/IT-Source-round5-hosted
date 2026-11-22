import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Bell, BellOff, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

interface PushNotificationToggleProps {
  className?: string;
  showTestButton?: boolean;
}

export function PushNotificationToggle({ className, showTestButton = false }: PushNotificationToggleProps) {
  const { 
    isSupported, 
    permission, 
    isSubscribed, 
    isLoading, 
    error,
    subscribe, 
    unsubscribe,
    sendTestNotification 
  } = usePushNotifications();
  const { toast } = useToast();
  const { i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';

  const handleToggle = async () => {
    if (isSubscribed) {
      const success = await unsubscribe();
      if (success) {
        toast({
          title: isArabic ? 'تم إيقاف الإشعارات' : 'Notifications disabled',
          description: isArabic ? 'لن تتلقى إشعارات على هذا الجهاز' : 'You will no longer receive push notifications on this device',
        });
      }
    } else {
      const success = await subscribe();
      if (success) {
        toast({
          title: isArabic ? 'تم تفعيل الإشعارات' : 'Notifications enabled',
          description: isArabic ? 'ستتلقى إشعارات فورية على هذا الجهاز' : 'You will receive push notifications on this device',
        });
      }
    }
  };

  const handleTest = async () => {
    const success = await sendTestNotification();
    if (success) {
      toast({
        title: isArabic ? 'تم إرسال إشعار تجريبي' : 'Test notification sent',
        description: isArabic ? 'يجب أن تراه قريباً' : 'You should see it shortly',
      });
    } else {
      toast({
        title: isArabic ? 'فشل الإرسال' : 'Failed to send',
        description: isArabic ? 'تعذر إرسال الإشعار التجريبي' : 'Could not send test notification',
        variant: 'destructive',
      });
    }
  };

  if (!isSupported) {
    return (
      <div className={cn("flex items-center gap-3 text-muted-foreground", className)}>
        <AlertCircle className="h-4 w-4" />
        <span className="text-sm">
          {isArabic ? 'الإشعارات غير مدعومة في هذا المتصفح' : 'Push notifications not supported'}
        </span>
      </div>
    );
  }

  if (permission === 'denied') {
    return (
      <div className={cn("flex items-center gap-3 text-orange-600 dark:text-orange-400", className)}>
        <BellOff className="h-4 w-4" />
        <span className="text-sm">
          {isArabic ? 'تم حظر الإشعارات. يرجى تفعيلها من إعدادات المتصفح' : 'Notifications blocked. Enable in browser settings'}
        </span>
      </div>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {isSubscribed ? (
            <Bell className="h-5 w-5 text-primary" />
          ) : (
            <BellOff className="h-5 w-5 text-muted-foreground" />
          )}
          <div>
            <Label htmlFor="push-toggle" className="font-medium cursor-pointer">
              {isArabic ? 'إشعارات الدفع' : 'Push Notifications'}
            </Label>
            <p className="text-xs text-muted-foreground">
              {isSubscribed 
                ? (isArabic ? 'ستتلقى إشعارات على هذا الجهاز' : 'Receive alerts on this device')
                : (isArabic ? 'تفعيل الإشعارات الفورية' : 'Enable desktop notifications')
              }
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          <Switch
            id="push-toggle"
            checked={isSubscribed}
            onCheckedChange={handleToggle}
            disabled={isLoading}
            data-testid="switch-push-notifications"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      {isSubscribed && (
        <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4" />
          {isArabic ? 'الإشعارات مفعلة' : 'Notifications active'}
        </div>
      )}

      {showTestButton && isSubscribed && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleTest}
          disabled={isLoading}
          className="w-full"
          data-testid="btn-test-notification"
        >
          <Bell className="h-4 w-4 mr-2" />
          {isArabic ? 'إرسال إشعار تجريبي' : 'Send Test Notification'}
        </Button>
      )}
    </div>
  );
}
