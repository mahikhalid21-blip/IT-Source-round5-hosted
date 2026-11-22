const WHATSAPP_API_URL = "https://graph.facebook.com/v21.0";

interface WhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
}

function getConfig(): WhatsAppConfig | null {
  if (process.env.WHATSAPP_ENABLED !== "1") return null;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId) return null;
  return { accessToken, phoneNumberId };
}

function formatPhone(phone: string): string {
  return phone.replace(/[^0-9]/g, "");
}

export async function sendWhatsAppMessage(
  to: string,
  message: string
): Promise<boolean> {
  const config = getConfig();
  if (!config) {
    console.log("[WhatsApp] Not configured — skipping notification");
    return false;
  }

  const phone = formatPhone(to);

  try {
    const res = await fetch(
      `${WHATSAPP_API_URL}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone,
          type: "text",
          text: { body: message },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error("[WhatsApp] Send failed:", res.status, JSON.stringify(err));
      return false;
    }

    console.log(`[WhatsApp] Message sent to ${phone}`);
    return true;
  } catch (error) {
    console.error("[WhatsApp] Error sending message:", error);
    return false;
  }
}

export async function sendWhatsAppTemplate(
  to: string,
  templateName: string,
  languageCode: string = "en",
  parameters: string[] = []
): Promise<boolean> {
  const config = getConfig();
  if (!config) {
    console.log("[WhatsApp] Not configured — skipping template notification");
    return false;
  }

  const phone = formatPhone(to);

  const components: any[] = [];
  if (parameters.length > 0) {
    components.push({
      type: "body",
      parameters: parameters.map((p) => ({ type: "text", text: p })),
    });
  }

  try {
    const res = await fetch(
      `${WHATSAPP_API_URL}/${config.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone,
          type: "template",
          template: {
            name: templateName,
            language: { code: languageCode },
            components,
          },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error("[WhatsApp] Template send failed:", res.status, JSON.stringify(err));
      return false;
    }

    console.log(`[WhatsApp] Template "${templateName}" sent to ${phone}`);
    return true;
  } catch (error) {
    console.error("[WhatsApp] Error sending template:", error);
    return false;
  }
}

export function getNotificationPhones(): string[] {
  const phones: string[] = [];
  const adminPhone = process.env.WHATSAPP_ADMIN_PHONE;
  if (adminPhone) phones.push(adminPhone);

  const extraPhones = process.env.WHATSAPP_EXTRA_PHONES;
  if (extraPhones) {
    extraPhones.split(",").forEach((p) => {
      const trimmed = p.trim();
      if (trimmed) phones.push(trimmed);
    });
  }

  return phones;
}

export async function notifyNewTicket(ticket: {
  title: string;
  priority: string;
  ticketType?: string;
  description?: string;
}, employeeName: string, companyName: string): Promise<void> {
  const phones = getNotificationPhones();
  if (phones.length === 0) return;

  const priorityLabels: Record<string, string> = {
    critical: "🔴 Critical",
    high: "🟠 High",
    medium: "🟡 Medium",
    low: "🟢 Low",
  };

  const typeLabels: Record<string, string> = {
    issue: "Technical Issue",
    request: "New Device Request",
    inquiry: "General Inquiry",
  };

  const message = [
    `🎫 *New Support Ticket*`,
    ``,
    `*From:* ${employeeName}`,
    `*Company:* ${companyName}`,
    `*Type:* ${typeLabels[ticket.ticketType || "issue"] || ticket.ticketType}`,
    `*Priority:* ${priorityLabels[ticket.priority] || ticket.priority}`,
    `*Subject:* ${ticket.title}`,
    ticket.description ? `*Details:* ${ticket.description.substring(0, 200)}${ticket.description.length > 200 ? "..." : ""}` : "",
    ``,
    `Please check the dashboard for more details.`,
  ]
    .filter(Boolean)
    .join("\n");

  for (const phone of phones) {
    await sendWhatsAppMessage(phone, message);
  }
}
