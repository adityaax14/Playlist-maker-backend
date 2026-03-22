import {Router} from "express";
import { loginUser,registerUser,logoutUser, refereshAccessToken,getCurrentUser } from "../controllers/user.controller.js";
//import {upload} from "../middlewares/multer.js"
import { verifyJWT } from "../middlewares/auth.middleware.js";
//import multer from "multer";
import { sendResetOTP,verifyOTPAndResetPassword } from "../controllers/user.controller.js";

const router=Router()

router.route("/register").post(
   registerUser)


router.route("/login").post(loginUser)

router.route("/logout").post(verifyJWT, logoutUser)
router.route("/referesh-token").post(refereshAccessToken)
//router.route(".change-password").post(verifyJWT,changeCurrentPassword)
router.route("/current-user").get(verifyJWT,getCurrentUser)
router.post("/send-otp", sendResetOTP);
router.post("/verify-otp", verifyOTPAndResetPassword);
//router.route("/update-account").patch(verifyJWT,updateAccountDetails)
//router.route("/avatar").patch(verifyJWT,upload.single("avatar"),updateUserAvatar)
//router.route("/cover-image").patch(verifyJWT,upload.single("coverImage"),updateUserCoverImage)
//router.route("/c/:username").get(verifyJWT,getUserChannelProfile)
//router.route("/history").get(verifyJWT,getWatchHistory)

export default router