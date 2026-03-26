import {asyncHandler} from "../utils/asyncHandler.js"
import {ApiError} from "../utils/ApiError.js"
import {User} from "../models/user.model.js"
import {uploadOnCloudinary} from "../utils/cloudnary.js"
import { ApiResponse } from "../utils/ApiResponse.js"
import jwt from "jsonwebtoken"
import mongoose from "mongoose"
import crypto from "crypto";
import { sendEmail } from "../utils/sendEmail.js"



const generateAccessAndRefereshTokens= async(userId)=>{
    try{
      const user= await User.findById(userId)
      const accessToken=user.generateAccessToken()
      const refereshToken=user.generateRefereshToken()
      user.refereshToken=refereshToken
      await user.save({validateBeforeSave:false})

      return {accessToken,refereshToken}
    }
    catch(error){
      throw new ApiError(500,"something went wrong while gernerting referesh and acess token")
    }
}

export const registerUser=asyncHandler(async(req,res)=>{
  const {username,email,password}=req.body
  if(!username || !email || !password ){
    throw new ApiError(400,"all fields are required")
  }

  const existingUser=await User.findOne({
    $or:[{email},{username}]
  });
  if(existingUser){
    throw new ApiError(400,"User already exists");
  }
  const user= await User.create({
    username:username.toLowerCase(),
    email,
    password
    
  });

  if(!user){
    throw new ApiError(400,"No user created");
  }

  const createdUser= await User.findById(user._id).select("-password -refereshToken");
  return res.status(200).json(new ApiResponse(200,createdUser,"User registered successfully"));
  


})



export const loginUser = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if ((!email && !username) || !password) {
    throw new ApiError(400, "Email/Username and password required");
  }

  const user = await User.findOne({
    $or: [{ email }, { username }]
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);
  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid credentials");
  }

  const { accessToken, refereshToken } =
    await generateAccessAndRefereshTokens(user._id);

  const loggedInUser = await User.findById(user._id)
    .select("-password -refereshToken");

  const options = {
  httpOnly: true,
  secure: true,
  sameSite: "none"
};



  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refereshToken", refereshToken, options)
    .json(
      new ApiResponse(200, { user: loggedInUser }, "Login successful")
    );
});


export const logoutUser=asyncHandler(async(req,res)=>{
  await User.findByIdAndUpdate(req.user._id,{
    $unset:{refereshToken:1}
  });
   const options = {
     httpOnly: true,
  secure: true,
sameSite: "none"
  };

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refereshToken", options)
    .json(new ApiResponse(200, {}, "Logged out"));
})

export const refereshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefereshToken = req.cookies.refereshToken || req.body.refereshToken;

  if (!incomingRefereshToken) {
    throw new ApiError(401, "Unauthorized request");
  }

  // ✅ wrap in try-catch — jwt.verify throws if token expired/invalid
  let decodedToken;
  try {
    decodedToken = jwt.verify(incomingRefereshToken, process.env.REFERESH_TOKEN_SECRET);
  } catch (err) {
    throw new ApiError(401, "Refresh token expired or invalid");
  }

  const user = await User.findById(decodedToken?._id);
  if (!user) {
    throw new ApiError(401, "Invalid refresh token");
  }

  if (incomingRefereshToken !== user?.refereshToken) {
    throw new ApiError(401, "Refresh token already used or expired");
  }

  const options = { httpOnly: true, secure: true, sameSite: "none" };

  const { accessToken, refereshToken } = await generateAccessAndRefereshTokens(user._id);

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refereshToken", refereshToken, options)
    .json(new ApiResponse(200, { accessToken, refereshToken }));
});
export const getCurrentUser= asyncHandler(async(req,res)=>{
    return res.status(200).json(new ApiResponse(200,req.user,"current user fetched sucessfully"))
  })
  
  export const forgotPassword= asyncHandler(async(req,res)=>{
    const {email}= req.body;

    const user= await User.findOne({email});
      if (!user) {
    throw new ApiError(404, "User not found");
  }

   const resetToken = user.generatePasswordResetToken();
  await user.save({ validateBeforeSave: false });

  const resetURL=  `${process.env.CLIENT_URL}/reset-password/${resetToken}`;
   return res.status(200).json(
    new ApiResponse(200, {}, "Reset link sent to email")
  );
  });

  export const resetPassword= asyncHandler(async(req,res)=>{
    const {token}= req.params;
    const {password}= req.body;
     const hashedToken = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

    const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpiry: { $gt: Date.now() }
  });

  if (!user) {
    throw new ApiError(400, "Token expired or invalid");
  }

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpiry = undefined;

  await user.save();

  return res.status(200).json(
    new ApiResponse(200, {}, "Password reset successful")
  );
   
  });

  

const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

export const sendResetOTP = asyncHandler(async (req, res) => {
  const { email } = req.body;

  const user = await User.findOne({ email });

  // Prevent email enumeration
  if (!user) {
    return res.status(200).json(
      new ApiResponse(200, {}, "If account exists, OTP sent")
    );
  }

  const otp = generateOTP();

  const hashedOTP = crypto
    .createHash("sha256")
    .update(otp)
    .digest("hex");

  user.otpCode = hashedOTP;
  user.otpExpiry = Date.now() + 10 * 60 * 1000; // 10 min
  user.otpAttempts = 0;

  await user.save({ validateBeforeSave: false });

  const message = `
    <h2>Password Reset OTP</h2>
    <p>Your LearnQ OTP is:</p>
    <h1 style="letter-spacing:5px;">${otp}</h1>
    <p>This code expires in 10 minutes.</p>
  `;

  await sendEmail({
    email: user.email,
    subject: "LearnQ Password Reset OTP",
    message
  });

  return res.status(200).json(
    new ApiResponse(200, {}, "OTP sent successfully")
  );
});

export const verifyOTPAndResetPassword = asyncHandler(async (req, res) => {
  const { email, otp, password } = req.body;

  const user = await User.findOne({ email });

  if (!user) {
    throw new ApiError(400, "Invalid OTP or expired");
  }

  if (user.otpAttempts >= 5) {
    throw new ApiError(400, "Too many attempts. Request new OTP.");
  }

  const hashedOTP = crypto
    .createHash("sha256")
    .update(otp)
    .digest("hex");

  if (
    user.otpCode !== hashedOTP ||
    user.otpExpiry < Date.now()
  ) {
    user.otpAttempts += 1;
    await user.save({ validateBeforeSave: false });
    throw new ApiError(400, "Invalid OTP or expired");
  }

  if (password.length < 6) {
    throw new ApiError(400, "Password must be at least 6 characters");
  }

  user.password = password;
  user.otpCode = undefined;
  user.otpExpiry = undefined;
  user.otpAttempts = 0;

  await user.save();

  return res.status(200).json(
    new ApiResponse(200, {}, "Password reset successful")
  );
});