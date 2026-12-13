

import express from "express";
import dotenv from "dotenv";
import connectDB from "./db.js";
import authRoute from "./routes/authRoute.js";
import cors from "cors"

dotenv.config();
console.log("Email configured:", !!process.env.EMAIL_USER);
console.log("App password configured:", !!process.env.EMAIL_PASS);

const app = express();
const PORT=process.env.PORT;

app.use(
   cors({
      origin : "http://localhost:5173"
   })
)

connectDB();

app.use(express.json());
app.use("/", authRoute);


 app.get("/", (req,resp) => {
    resp.send("This is my express server");
 })

 app.listen(PORT, () => {
    console.log("Server is running this port", PORT)
 });