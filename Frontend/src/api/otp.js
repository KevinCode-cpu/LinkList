import API from './api';

export const sendOtp = async (phone) => {

  const res = await API.post("/otp/send", null, { params: { phone } });

  return res.data;
};


export const verifyOtp = async (phone, otp) => {

  const res = await API.post("/otp/verify", null, { params: { phone, otp, role: "customer" } });

  return res.data;
};
