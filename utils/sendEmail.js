


import nodemailer from "nodemailer";

async function sendEmail(to, otp) {

    // Create transporter when the function is called
    const transporter = nodemailer.createTransport({
        service: "gmail",

        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    });

    const mailOptions = {
        from: `"MyShop" <${process.env.EMAIL_USER}>`,
        to: to,
        subject: "MyShop Login OTP Verification",

        html: `
            <h2>Welcome to MyShop!</h2>
            <p>Your login OTP is:</p>

            <h1 style="color: blue; letter-spacing: 8px;">
                ${otp}
            </h1>

            <p>This OTP is valid for 2 minutes.</p>
            <p>Please do not share this OTP.</p>
        `
    };

    await transporter.sendMail(mailOptions);

    console.log("OTP email sent successfully");
}

export default sendEmail;
