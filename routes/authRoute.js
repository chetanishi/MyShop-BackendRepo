

import express from "express";
import bcrypt from "bcrypt";
import userData from "../model/user.js";
import otpData from "../model/otp.js";
import jwt from "jsonwebtoken";
import { randomInt } from "crypto";
import sendEmail from "../utils/sendEmail.js";

const router = express.Router();

router.post("/signup", async (req, resp) => {

    try {
        const { name, email, password } = req.body;
        const hashPassword = await bcrypt.hash(password, 10);

        const user = new userData({
            name,
            email,
            password: hashPassword
        })

        await user.save();

        const token = jwt.sign(
            {
                id: user._id,
                email: user.email
            },
            process.env.JWT,
            {
                expiresIn: "7d"
            })

        return resp.status(200).json({
            message: "User is SignUp Successfully",
            token
        })

    }
    catch (error) {
        console.log(error.message);
    }
})



router.post("/login", async (req, resp) => {

    try {
        const { email, password } = req.body;

        // 1. Find user in MongoDB
        const user = await userData.findOne({ email });

        if (!user) {
            return resp.status(404).json({
                message: "User not found"
            });
        }

        // 2. Compare entered password with hashed password
        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return resp.status(401).json({
                message: "Password does not match"
            });
        }

        // 3. Generate a random 6-digit OTP
        const otp = randomInt(100000, 1000000).toString();

        // 4. Hash OTP before storing in MongoDB
        const otpHash = await bcrypt.hash(otp, 10);

        // 5. Set OTP expiration to 2 minutes
        const expiresAt = new Date(Date.now() + 2 * 60 * 1000);

        // 6. Save OTP in MongoDB
        // Replaces any previous OTP for this user

        await otpData.findOneAndUpdate(
            { userId: user._id },
            {
                $set: {
                    otpHash,
                    expiresAt,
                    attempts: 0,
                    lastSentAt: new Date(),
                    resendCount: 0,
                    windowStartedAt: new Date()
                }
            },
            {
                upsert: true,
                runValidators: true
            }
        );


        // 7. Send OTP to registered email
        try {
            await sendEmail(user.email, otp);
        } catch (emailError) {

            // Remove OTP if email delivery fails
            await otpData.deleteOne({ userId: user._id });

            console.error("Email sending error:", emailError.message);

            return resp.status(500).json({
                message: "Unable to send OTP. Please try again."
            });
        }

        // 8. Do not generate JWT yet
        return resp.status(200).json({
            message: "OTP sent successfully to your registered email.",
            otpRequired: true,
            email: user.email
        });

    } catch (error) {

        console.error("Login error:", error.message);

        return resp.status(500).json({
            message: "Something went wrong during login."
        });
    }
});




// VERIFY OTP API
router.post("/verify-otp", async (req, resp) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return resp.status(400).json({
                message: "Email and OTP are required."
            });
        }

        if (!/^\d{6}$/.test(String(otp))) {
            return resp.status(400).json({
                message: "Please enter a valid 6-digit OTP."
            });
        }

        // Find registered user
        const user = await userData.findOne({ email });

        if (!user) {
            return resp.status(404).json({
                message: "User not found."
            });
        }

        // Find OTP record
        const otpRecord = await otpData.findOne({
            userId: user._id
        });

        if (!otpRecord) {
            return resp.status(400).json({
                message: "OTP not found. Please login again."
            });
        }

        // Check expiry on the backend
        if (Date.now() >= otpRecord.expiresAt.getTime()) {
            await otpData.deleteOne({
                _id: otpRecord._id
            });

            return resp.status(400).json({
                message: "OTP expired. Please resend OTP."
            });
        }

        // Maximum 5 incorrect attempts
        if (otpRecord.attempts >= 5) {
            await otpData.deleteOne({
                _id: otpRecord._id
            });

            return resp.status(429).json({
                message: "Too many incorrect attempts. Please login again."
            });
        }

        // Compare entered OTP with hashed OTP
        const isMatch = await bcrypt.compare(
            String(otp),
            otpRecord.otpHash
        );

        if (!isMatch) {
            const updatedRecord = await otpData.findOneAndUpdate(
                {
                    _id: otpRecord._id,
                    attempts: { $lt: 5 }
                },
                {
                    $inc: { attempts: 1 }
                },
                {
                    returnDocument: "after"
                }
            );

            if (!updatedRecord || updatedRecord.attempts >= 5) {
                await otpData.deleteOne({
                    _id: otpRecord._id
                });

                return resp.status(429).json({
                    message: "Too many incorrect attempts. Please login again."
                });
            }

            return resp.status(401).json({
                message: `Incorrect OTP. ${5 - updatedRecord.attempts} attempts remaining.`
            });
        }

        // Consume OTP only once.
        // If another request already consumed it, this returns null.
        const consumedOTP = await otpData.findOneAndDelete({
            _id: otpRecord._id,
            otpHash: otpRecord.otpHash,
            expiresAt: { $gt: new Date() }
        });

        if (!consumedOTP) {
            return resp.status(400).json({
                message: "OTP is expired or already used."
            });
        }

        // Generate JWT only after successful OTP verification
        const token = jwt.sign(
            {
                id: user._id,
                email: user.email
            },
            process.env.JWT,
            {
                expiresIn: "7d"
            }
        );

        return resp.status(200).json({
            message: "OTP verified successfully. Login successful!",
            token
        });

    } catch (error) {
        console.error("OTP verification error:", error.message);

        return resp.status(500).json({
            message: "Something went wrong during OTP verification."
        });
    }
});




// RESEND OTP API
router.post("/resend-otp", async (req, resp) => {
    try {
        const { email } = req.body;

        if (!email) {
            return resp.status(400).json({
                message: "Email is required."
            });
        }

        const user = await userData.findOne({ email });

        if (!user) {
            return resp.status(404).json({
                message: "User not found."
            });
        }

        const otpRecord = await otpData.findOne({
            userId: user._id
        });

        if (!otpRecord) {
            return resp.status(400).json({
                message: "Please login again to request an OTP."
            });
        }

        const now = new Date();

        // 60-second cooldown
        const timeSinceLastSent =
            now.getTime() - otpRecord.lastSentAt.getTime();

        if (timeSinceLastSent < 60 * 1000) {
            const remaining = Math.ceil(
                (60 * 1000 - timeSinceLastSent) / 1000
            );

            return resp.status(429).json({
                message: `Please wait ${remaining} seconds before requesting another OTP.`
            });
        }

        // One-hour resend limit
        const oneHour = 60 * 60 * 1000;

        let resendCount = otpRecord.resendCount;

        let windowStartedAt = otpRecord.windowStartedAt;

        if (now.getTime() - windowStartedAt.getTime() >= oneHour) {
            resendCount = 0;
            windowStartedAt = now;
        }

        if (resendCount >= 5) {
            return resp.status(429).json({
                message: "You have reached the resend limit. Please try again after one hour."
            });
        }

        // Generate new OTP
        const newOTP = randomInt(100000, 1000000).toString();

        const otpHash = await bcrypt.hash(newOTP, 10);

        const expiresAt = new Date(
            now.getTime() + 2 * 60 * 1000
        );

        // Update OTP record
        await otpData.findOneAndUpdate(
            {
                _id: otpRecord._id
            },
            {
                $set: {
                    otpHash,
                    expiresAt,
                    attempts: 0,
                    lastSentAt: now,
                    resendCount: resendCount + 1,
                    windowStartedAt
                }
            },
            {
                runValidators: true
            }
        );

        // Send new OTP email
        try {
            await sendEmail(user.email, newOTP);
        } catch (emailError) {
            await otpData.deleteOne({
                _id: otpRecord._id
            });

            console.error(
                "Resend email error:",
                emailError.message
            );

            return resp.status(500).json({
                message: "Unable to send OTP. Please login again."
            });
        }

        return resp.status(200).json({
            message: "New OTP sent successfully to your email."
        });

    } catch (error) {
        console.error("Resend OTP error:", error.message);

        return resp.status(500).json({
            message: "Something went wrong while resending OTP."
        });
    }
});




export default router;