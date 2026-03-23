import mongoose from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken"
import crypto from "crypto"

const userSchema=new mongoose.Schema(
   {
    username:{
      type:String,
      required:true,
      unique:true,
      trim:true
    }
   ,
   fullname:{
    type:String
    

   },
   email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true
    },

    password: {
      type: String,
      required: true
    },
    refereshToken: {
  type: String
},

    avatar: String,
    coverImage: String,

   otpCode: String,
   otpExpiry: Date,
   otpAttempts:{
    type:Number,
    default:0
   }
  },{timestamps:true}
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  this.password = await bcrypt.hash(this.password, 10);
});


userSchema.methods.isPasswordCorrect = async function (password) {
  return await bcrypt.compare(password, this.password);
};

userSchema.methods.generatePasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString("hex");

  this.passwordResetToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  this.passwordResetExpiry = Date.now() + 15 * 60 * 1000; // 15 min

  return resetToken;
};

userSchema.methods.generateAccessToken= function() {
    return jwt.sign(
      {
          _id: this._id,
          email:this.email,
          username:this.username,
          fullname:this.fullname
      },
      process.env.ACCESS_TOKEN_SECRET,
      {
        expiresIn:process.env.ACCESS_TOKEN_EXPIRY
      }
    )
}

userSchema.methods.generateRefereshToken= function() {
   return jwt.sign(
      {
          _id: this._id,
          
      },
      process.env.REFERESH_TOKEN_SECRET,
      {
        expiresIn:process.env.REFERESH_TOKEN_EXPIRY
      }
    )
}

export const User=mongoose.model("User",userSchema);