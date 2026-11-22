import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  // Direct Resend API key works on any host (staging, local, non-Replit deploys).
  // Replit connector lookup below only exists inside Replit.
  if (process.env.RESEND_API_KEY) {
    return {
      apiKey: process.env.RESEND_API_KEY,
      fromEmail: process.env.RESEND_FROM_EMAIL || ''
    };
  }

  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('Resend not configured: set RESEND_API_KEY or connect Resend in Replit');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key)) {
    throw new Error('Resend not connected');
  }
  return {
    apiKey: connectionSettings.settings.api_key, 
    fromEmail: connectionSettings.settings.from_email
  };
}

async function getResendClient() {
  if (process.env.EMAIL_ENABLED !== '1') throw new Error('Email sending is disabled for this demo');
  const { apiKey, fromEmail } = await getCredentials();
  if (!fromEmail) throw new Error('An approved email sender is required');
  return {
    client: new Resend(apiKey),
    fromEmail
  };
}

export interface NewTicketEmailData {
  ticketId: string;
  ticketTitle: string;
  ticketDescription: string;
  priority: string;
  category: string;
  companyName: string;
  createdByName: string;
  recipientEmail: string;
  recipientName: string;
}

export async function sendNewTicketNotification(data: NewTicketEmailData): Promise<boolean> {
  try {
    const { client, fromEmail } = await getResendClient();
    
    const priorityColors: Record<string, string> = {
      critical: '#dc2626',
      high: '#ea580c',
      medium: '#ca8a04',
      low: '#16a34a'
    };

    const priorityColor = priorityColors[data.priority] || '#6b7280';
    
    const htmlContent = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #f5f7fa; margin: 0; padding: 20px; }
          .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
          .header { background: #0B1F3B; color: white; padding: 24px; text-align: center; }
          .header h1 { margin: 0; font-size: 20px; }
          .content { padding: 24px; }
          .section { margin-bottom: 24px; }
          .section-title { font-size: 16px; font-weight: 600; color: #0B1F3B; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0; }
          .ticket-info { background: #f8fafc; border-radius: 8px; padding: 16px; margin-bottom: 16px; }
          .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; }
          .info-row:last-child { border-bottom: none; }
          .label { color: #64748b; font-size: 14px; }
          .value { color: #1e293b; font-weight: 600; font-size: 14px; }
          .priority-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; color: white; font-size: 12px; font-weight: 600; }
          .description { background: #fefce8; border-left: 4px solid #eab308; padding: 16px; margin-top: 16px; border-radius: 0 8px 8px 0; }
          .description-ar { background: #fefce8; border-right: 4px solid #eab308; border-left: none; padding: 16px; margin-top: 16px; border-radius: 8px 0 0 8px; text-align: right; direction: rtl; }
          .footer { background: #f1f5f9; padding: 16px; text-align: center; color: #64748b; font-size: 12px; }
          .divider { height: 1px; background: #e2e8f0; margin: 24px 0; }
          .rtl { direction: rtl; text-align: right; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎫 New Support Ticket / تذكرة دعم جديدة</h1>
          </div>
          <div class="content">
            <!-- English Section -->
            <div class="section">
              <div class="section-title">English</div>
              <p>Hello ${data.recipientName},</p>
              <p>A new support ticket has been created that requires your attention:</p>
              
              <div class="ticket-info">
                <div class="info-row">
                  <span class="label">Ticket ID:</span>
                  <span class="value">${data.ticketId}</span>
                </div>
                <div class="info-row">
                  <span class="label">Title:</span>
                  <span class="value">${data.ticketTitle}</span>
                </div>
                <div class="info-row">
                  <span class="label">Priority:</span>
                  <span class="priority-badge" style="background: ${priorityColor}">${data.priority}</span>
                </div>
                <div class="info-row">
                  <span class="label">Category:</span>
                  <span class="value">${data.category}</span>
                </div>
                <div class="info-row">
                  <span class="label">Company:</span>
                  <span class="value">${data.companyName}</span>
                </div>
                <div class="info-row">
                  <span class="label">Created by:</span>
                  <span class="value">${data.createdByName}</span>
                </div>
              </div>
              
              <div class="description">
                <strong>Description:</strong><br>
                ${data.ticketDescription}
              </div>
            </div>
            
            <div class="divider"></div>
            
            <!-- Arabic Section -->
            <div class="section rtl">
              <div class="section-title">العربية</div>
              <p>مرحباً ${data.recipientName}،</p>
              <p>تم إنشاء تذكرة دعم جديدة تتطلب انتباهك:</p>
              
              <div class="ticket-info">
                <div class="info-row">
                  <span class="value">${data.ticketId}</span>
                  <span class="label">رقم التذكرة:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.ticketTitle}</span>
                  <span class="label">العنوان:</span>
                </div>
                <div class="info-row">
                  <span class="priority-badge" style="background: ${priorityColor}">${data.priority}</span>
                  <span class="label">الأولوية:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.category}</span>
                  <span class="label">الفئة:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.companyName}</span>
                  <span class="label">الشركة:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.createdByName}</span>
                  <span class="label">أنشأها:</span>
                </div>
              </div>
              
              <div class="description-ar">
                <strong>الوصف:</strong><br>
                ${data.ticketDescription}
              </div>
            </div>
          </div>
          <div class="footer">
            <p>IT Source - Management System</p>
            <p>This email was sent automatically. Please do not reply.</p>
            <p>هذا البريد الإلكتروني تم إرساله تلقائياً. يرجى عدم الرد عليه.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    // The Resend SDK reports API failures in the result instead of throwing.
    const { data: sent, error } = await client.emails.send({
      from: fromEmail || 'noreply@resend.dev',
      to: data.recipientEmail,
      subject: `[New Ticket / تذكرة جديدة] ${data.ticketTitle} - ${data.priority}`,
      html: htmlContent
    });
    if (error || !sent) {
      console.error(`Email notification NOT sent for ticket ${data.ticketId} to ${data.recipientEmail}:`, error);
      return false;
    }

    console.log(`Email notification sent for ticket ${data.ticketId} to ${data.recipientEmail}`);
    return true;
  } catch (error) {
    console.error('Failed to send email notification:', error);
    return false;
  }
}

export interface TicketAssignmentEmailData {
  ticketId: string;
  ticketTitle: string;
  ticketDescription: string;
  priority: string;
  category: string;
  companyName: string;
  assignedEngineerName: string;
  assignedByName: string;
}

// No inherited external recipient. Configure only an approved test inbox.
const assignmentRecipient = () => process.env.RESEND_ASSIGNMENT_TO || ''; 

export async function sendTicketAssignmentNotification(data: TicketAssignmentEmailData): Promise<boolean> {
  const SUPPORT_EMAIL = assignmentRecipient();
  if (!SUPPORT_EMAIL) return false;
  try {
    const { client, fromEmail } = await getResendClient();
    
    const priorityColors: Record<string, string> = {
      critical: '#dc2626',
      high: '#ea580c',
      medium: '#ca8a04',
      low: '#16a34a'
    };

    const priorityColor = priorityColors[data.priority] || '#6b7280';
    
    const htmlContent = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #f5f7fa; margin: 0; padding: 20px; }
          .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
          .header { background: #0B1F3B; color: white; padding: 24px; text-align: center; }
          .header h1 { margin: 0; font-size: 20px; }
          .content { padding: 24px; }
          .section { margin-bottom: 24px; }
          .section-title { font-size: 16px; font-weight: 600; color: #0B1F3B; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0; }
          .ticket-info { background: #f8fafc; border-radius: 8px; padding: 16px; margin-bottom: 16px; }
          .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; }
          .info-row:last-child { border-bottom: none; }
          .label { color: #64748b; font-size: 14px; }
          .value { color: #1e293b; font-weight: 600; font-size: 14px; }
          .priority-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; color: white; font-size: 12px; font-weight: 600; }
          .assignment-badge { background: #10b981; color: white; padding: 8px 16px; border-radius: 8px; display: inline-block; margin: 8px 0; }
          .description { background: #fefce8; border-left: 4px solid #eab308; padding: 16px; margin-top: 16px; border-radius: 0 8px 8px 0; }
          .description-ar { background: #fefce8; border-right: 4px solid #eab308; border-left: none; padding: 16px; margin-top: 16px; border-radius: 8px 0 0 8px; text-align: right; direction: rtl; }
          .footer { background: #f1f5f9; padding: 16px; text-align: center; color: #64748b; font-size: 12px; }
          .divider { height: 1px; background: #e2e8f0; margin: 24px 0; }
          .rtl { direction: rtl; text-align: right; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🔧 Ticket Assigned / تم تعيين التذكرة</h1>
          </div>
          <div class="content">
            <!-- English Section -->
            <div class="section">
              <div class="section-title">English</div>
              <p>A ticket has been assigned to an IT Representative:</p>
              
              <div class="assignment-badge">
                Assigned to: ${data.assignedEngineerName}
              </div>
              
              <div class="ticket-info">
                <div class="info-row">
                  <span class="label">Ticket ID:</span>
                  <span class="value">${data.ticketId}</span>
                </div>
                <div class="info-row">
                  <span class="label">Title:</span>
                  <span class="value">${data.ticketTitle}</span>
                </div>
                <div class="info-row">
                  <span class="label">Priority:</span>
                  <span class="priority-badge" style="background: ${priorityColor}">${data.priority}</span>
                </div>
                <div class="info-row">
                  <span class="label">Category:</span>
                  <span class="value">${data.category}</span>
                </div>
                <div class="info-row">
                  <span class="label">Company:</span>
                  <span class="value">${data.companyName}</span>
                </div>
                <div class="info-row">
                  <span class="label">Assigned by:</span>
                  <span class="value">${data.assignedByName}</span>
                </div>
              </div>
              
              <div class="description">
                <strong>Description:</strong><br>
                ${data.ticketDescription}
              </div>
            </div>
            
            <div class="divider"></div>
            
            <!-- Arabic Section -->
            <div class="section rtl">
              <div class="section-title">العربية</div>
              <p>تم تعيين تذكرة إلى ممثل تقنية المعلومات:</p>
              
              <div class="assignment-badge">
                تم التعيين إلى: ${data.assignedEngineerName}
              </div>
              
              <div class="ticket-info">
                <div class="info-row">
                  <span class="value">${data.ticketId}</span>
                  <span class="label">رقم التذكرة:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.ticketTitle}</span>
                  <span class="label">العنوان:</span>
                </div>
                <div class="info-row">
                  <span class="priority-badge" style="background: ${priorityColor}">${data.priority}</span>
                  <span class="label">الأولوية:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.category}</span>
                  <span class="label">الفئة:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.companyName}</span>
                  <span class="label">الشركة:</span>
                </div>
                <div class="info-row">
                  <span class="value">${data.assignedByName}</span>
                  <span class="label">تم التعيين بواسطة:</span>
                </div>
              </div>
              
              <div class="description-ar">
                <strong>الوصف:</strong><br>
                ${data.ticketDescription}
              </div>
            </div>
          </div>
          <div class="footer">
            <p>IT Source - Management System</p>
            <p>This email was sent automatically. Please do not reply.</p>
            <p>هذا البريد الإلكتروني تم إرساله تلقائياً. يرجى عدم الرد عليه.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const { data: sent, error } = await client.emails.send({
      from: fromEmail || 'noreply@resend.dev',
      to: SUPPORT_EMAIL,
      subject: `[Ticket Assigned / تم التعيين] ${data.ticketTitle} → ${data.assignedEngineerName}`,
      html: htmlContent
    });
    if (error || !sent) {
      console.error(`Assignment notification NOT sent for ticket ${data.ticketId} to ${SUPPORT_EMAIL}:`, error);
      return false;
    }

    console.log(`Assignment notification sent for ticket ${data.ticketId} to ${SUPPORT_EMAIL}`);
    return true;
  } catch (error) {
    console.error('Failed to send assignment notification:', error);
    return false;
  }
}

export interface SecretaryEmailData {
  to: string;
  subject: string;
  html: string;
}

export async function sendSecretaryEmail(data: SecretaryEmailData): Promise<boolean> {
  try {
    const { client, fromEmail } = await getResendClient();
    const { data: sent, error } = await client.emails.send({
      from: fromEmail || 'noreply@resend.dev',
      to: data.to,
      subject: data.subject,
      html: data.html,
    });
    if (error || !sent) {
      console.error(`Secretary email NOT sent to ${data.to}:`, error);
      throw new Error(error?.message || 'Resend send failed');
    }
    console.log(`Secretary email sent to ${data.to}`);
    return true;
  } catch (error) {
    console.error('Failed to send secretary email:', error);
    throw error;
  }
}
