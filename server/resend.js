async function sendAdminOrderNotification(order) {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;
    const adminEmail = process.env.ADMIN_EMAIL;

    if (!apiKey || !fromEmail || !adminEmail) {
      throw new Error("Email environment variables are missing");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: `FragrancesIN Orders <${fromEmail}>`,
        to: [adminEmail],
        subject: `New Order Received - #${order.orderNumber}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">
            <h2 style="color:#064e3b">FragrancesIN - New Order</h2>
            <p>A new order has been received.</p>
            <hr>
            <p><b>Order Number:</b> ${order.orderNumber}</p>
            <p><b>Customer:</b> ${order.customerName}</p>
            <p><b>Total:</b> ${order.total}</p>
            <p>Please log in to your admin dashboard to view the order.</p>
          </div>
        `
      }),
      signal: AbortSignal.timeout(15000)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(JSON.stringify(result));
    }

    console.log("Admin notification email sent:", result.id);
    return result;

  } catch (error) {
    console.error("Admin notification email failed:", error.message);
    return null;
  }
}

module.exports = { sendAdminOrderNotification };
