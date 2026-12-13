import mongoose from "mongoose";

const User=mongoose.Schema({
    name : {
        type : String,
        required : true
    },

    email : {
        type : String,
        required : true,
        unique : true
    },

    password : {
        type : String,
        required : true
    }
})

 const userData = mongoose.model("MyShop", User);

 export default userData;