
import mongoose from "mongoose";

const otpSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MyShop",
        required: true,
        unique: true
    },

    otpHash: {
        type: String,
        required: true
    },

    expiresAt: {
        type: Date,
        required: true,
        index: {
            expires: 0
        }
    },

    attempts: {
        type: Number,
        default: 0
    },

    // Time when the last OTP email was sent
    lastSentAt: {
        type: Date,
        default: Date.now
    },

    // Resend limit tracking
    resendCount: {
        type: Number,
        default: 0
    },

    windowStartedAt: {
        type: Date,
        default: Date.now
    }
});

const otpData = mongoose.model("OTP", otpSchema);

export default otpData;
