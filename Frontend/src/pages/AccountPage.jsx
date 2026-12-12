import React,{
useCallback,
useEffect,
useState
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { clearSession } from "../lib/session";
import { getProfile } from "../api/profile";
import {
getCustomerDashboard
}
from "../api/dashboard";
import LoadingSkeleton from "@/components/LoadingSkeleton";
import CallbackRequestCard from "../components/CallbackRequestCard";
import { Button } from "@/components/ui/button";
import { postingStatus } from "../components/PostingDetails";
import { useVisiblePolling } from "../lib/useVisiblePolling";
import { useSentCallbacks } from "../lib/useSentCallbacks";
import { useServicePostAccess } from "../lib/servicePostAccess";
import {
    Heart,
    CalendarDays,
    PhoneCall,                                                                                                                                                                                                                                                                                      
    Star,
    UserCircle,
    ArrowRight,
    Sparkles,
    Search,
    Bell,
    ShieldCheck
} from "lucide-react";

const AccountPage = () => {

    const navigate = useNavigate();
    const { canViewServicePosts } = useServicePostAccess();

    const [dashboard, setDashboard] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loadingDashboard, setLoadingDashboard] = useState(true);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const { requests, error: callbackError, refresh: refreshCallbacks } = useSentCallbacks();
    const accepted = requests?.filter(request => request.status === "accepted") || [];

    const handleLogout = () => {

        clearSession();

        window.location.replace("/");

    };

    const loadDashboard = useCallback(async signal => {
        try {
            const data = await getCustomerDashboard(signal);
            if (!signal.aborted) setDashboard(data);
        } catch (err) {
            if (!signal.aborted) console.error(err);
        } finally {
            if (!signal.aborted) setLoadingDashboard(false);
        }
    }, []);
    useVisiblePolling(loadDashboard);

    useEffect(() => {
        let active = true;
        getProfile().then(data => { if (active) setProfile(data); })
            .catch(err => { if (active) console.error(err); })
            .finally(() => { if (active) setLoadingProfile(false); });
        return () => { active = false; };
    }, []);

   if (loadingDashboard || loadingProfile) {
    return <LoadingSkeleton />;
}

    const userName =
        dashboard?.customer_name || "Customer";

    const completedFields = [

        profile?.full_name,

        profile?.email,

        profile?.phone,

        profile?.address,

        profile?.locality,

        profile?.district,

        profile?.state,

        profile?.pin_code

    ].filter(Boolean).length;

    const completion = Math.round(
        (completedFields / 8) * 100
    );

    return (

        <div className="min-h-screen bg-slate-100">

            <div className="max-w-7xl mx-auto px-6 py-8">

                {/* ===================================================== */}
{/* HERO */}
{/* ===================================================== */}

<div
className="
relative
overflow-hidden
rounded-[32px]
bg-gradient-to-br
from-blue-700
via-indigo-700
to-slate-900
text-white
shadow-2xl
p-10
"
>

{/* Background Decoration */}

<div
className="
absolute
top-0
right-0
w-96
h-96
rounded-full
bg-white/10
blur-3xl
"
/>

<div
className="
relative
z-10
flex
flex-col
lg:flex-row
justify-between
items-center
gap-10
"
>

{/* ================= LEFT ================= */}

<div className="flex-1">

<div className="flex flex-wrap gap-3">

<span
className="
bg-white/15
backdrop-blur-md
px-4
py-2
rounded-full
text-sm
font-medium
"
>

Customer Dashboard

</span>

<span
className="
bg-green-500
px-4
py-2
rounded-full
text-sm
font-semibold
"
>

Verified Customer

</span>

</div>

<h1
className="
text-5xl
font-extrabold
leading-tight
mt-6
"
>

Welcome back,

<br />

{userName}

👋

</h1>

<p
className="
text-blue-100
text-lg
leading-8
mt-6
max-w-2xl
"
>

Manage bookings,

discover trusted professionals,

track callbacks,

save favourite providers

and explore every LinkList service

from one beautiful dashboard.

</p>

<div className="flex flex-wrap gap-4 mt-8">

<button

onClick={() => navigate("/")}

className="
bg-white
text-blue-700
font-semibold
px-6
py-3
rounded-2xl
hover:scale-105
transition
"

>

Explore Services

</button>

<button

onClick={() => navigate("/profile")}

className="
bg-white/10
backdrop-blur-md
border
border-white/20
px-6
py-3
rounded-2xl
hover:bg-white/20
transition
"

>

Complete Profile

</button>
</div>

</div>

{/* ================= RIGHT ================= */}

<div
className="
flex
flex-col
items-center
gap-5
"
>

{

localStorage.getItem("user_photo")

?

(

<img

src={localStorage.getItem("user_photo")}

alt="Profile"

className="
w-40
h-40
rounded-full
border-4
border-white/30
object-cover
shadow-2xl
"

/>

)

:

(

<div
className="
w-40
h-40
rounded-full
bg-white/15
border-4
border-white/20
flex
items-center
justify-center
text-6xl
font-bold
shadow-2xl
"
>

{

(userName || "U")

.charAt(0)

.toUpperCase()

}

</div>

)

}

<div
className="
bg-white/10
backdrop-blur-md
rounded-2xl
px-6
py-4
w-full
text-center
"
>

<p className="text-sm text-blue-100">

Signed in as

</p>

<p className="font-semibold mt-1">

{userName}

</p>

</div>

</div>

</div>

</div>
      {/* ===================================================== */}
{/* QUICK ACTIONS */}
{/* ===================================================== */}

<div className="mt-10">

    <div className="flex items-center justify-between mb-7">

        <div>

            <h2 className="text-3xl font-bold">

                Quick Actions

            </h2>

            <p className="text-gray-500 mt-2">

                Everything important at one place.

            </p>

        </div>

    </div>

    <div
    className={`grid grid-cols-1 sm:grid-cols-2 gap-7 ${canViewServicePosts ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}
    >

        {/* ================= Saved Providers ================= */}

        <div

            onClick={() => navigate("/saved-providers")}

            className="
            group
            bg-white
            rounded-[28px]
            p-7
            shadow-lg
            hover:shadow-2xl
            hover:-translate-y-2
            transition-all
            duration-300
            cursor-pointer
            border
            border-transparent
            hover:border-pink-300
            "

        >

            <div className="flex justify-between">

                <div
                className="
                w-16
                h-16
                rounded-2xl
                bg-pink-100
                flex
                items-center
                justify-center
                "
                >

                    <Heart
                    size={30}
                    className="text-pink-600"
                    />

                </div>

                <ArrowRight
                className="
                text-gray-400
                group-hover:text-pink-600
                group-hover:translate-x-2
                transition
                "
                />

            </div>

            <h3 className="text-xl font-bold mt-6">

                Saved Providers

            </h3>

            <p className="text-5xl font-bold text-pink-600 mt-4">

               {dashboard?.saved_providers || 0}

            </p>

            <p className="text-gray-500 mt-4 leading-7">

                Providers you've bookmarked for future services.

            </p>

        </div>

        {canViewServicePosts && <div

            onClick={() => navigate("/job-submissions")}

            className="
            group
            bg-white
            rounded-[28px]
            p-7
            shadow-lg
            hover:shadow-2xl
            hover:-translate-y-2
            transition-all
            duration-300
            cursor-pointer
            border
            border-transparent
            hover:border-blue-300
            "

        >

            <div className="flex justify-between">

                <div
                className="
                w-16
                h-16
                rounded-2xl
                bg-blue-100
                flex
                items-center
                justify-center
                "
                >

                    <CalendarDays
                    size={30}
                    className="text-blue-600"
                    />

                </div>

                <ArrowRight
                className="
                text-gray-400
                group-hover:text-blue-600
                group-hover:translate-x-2
                transition
                "
                />

            </div>

            <h3 className="text-xl font-bold mt-6">

                My Service Posts

            </h3>

            <p className="text-5xl font-bold text-blue-600 mt-4">

                {dashboard?.jobs_posted || 0}

            </p>

            <p className="text-gray-500 mt-4 leading-7">

                Track your service offers through review and publication.

            </p>

        </div>}

        {/* ================= Callbacks ================= */}

        <div

            onClick={() => navigate("/my-requests")}

            className="
            group
            bg-white
            rounded-[28px]
            p-7
            shadow-lg
            hover:shadow-2xl
            hover:-translate-y-2
            transition-all
            duration-300
            cursor-pointer
            border
            border-transparent
            hover:border-green-300
            "

        >

            <div className="flex justify-between">

                <div
                className="
                w-16
                h-16
                rounded-2xl
                bg-green-100
                flex
                items-center
                justify-center
                "
                >

                    <PhoneCall
                    size={30}
                    className="text-green-600"
                    />

                </div>

                <ArrowRight
                className="
                text-gray-400
                group-hover:text-green-600
                group-hover:translate-x-2
                transition
                "
                />

            </div>

            <h3 className="text-xl font-bold mt-6">

                Callback Requests

            </h3>

            <p className="text-5xl font-bold text-green-600 mt-4">

                {dashboard?.callback_requests || 0}

            </p>

            <p className="text-gray-500 mt-4 leading-7">

                Track replies and see shared contact numbers.

            </p>

        </div>

        {/* ================= Reviews ================= */}

        <div

            onClick={() => navigate("/my-reviews")}

            className="
            group
            bg-white
            rounded-[28px]
            p-7
            shadow-lg
            hover:shadow-2xl
            hover:-translate-y-2
            transition-all
            duration-300
            cursor-pointer
            border
            border-transparent
            hover:border-yellow-300
            "

        >

            <div className="flex justify-between">

                <div
                className="
                w-16
                h-16
                rounded-2xl
                bg-yellow-100
                flex
                items-center
                justify-center
                "
                >

                    <Star
                    size={30}
                    className="text-yellow-500"
                    />

                </div>

                <ArrowRight
                className="
                text-gray-400
                group-hover:text-yellow-500
                group-hover:translate-x-2
                transition
                "
                />

            </div>

            <h3 className="text-xl font-bold mt-6">

                My Reviews

            </h3>

            <p className="text-5xl font-bold text-yellow-500 mt-4">

                {dashboard?.reviews || 0}

            </p>

            <p className="text-gray-500 mt-4 leading-7">

                Ratings and feedback you've shared.

            </p>

        </div>

    </div>

</div>

                              {/* ===================================================== */}
{/* PROFILE + RECENT ACTIVITY */}
{/* ===================================================== */}

<section aria-labelledby="accepted-callbacks" className="mt-8 rounded-[30px] bg-white p-6 shadow-lg sm:p-8">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 id="accepted-callbacks" className="text-2xl font-bold text-slate-900">Accepted Callback Requests</h2>
    <Button asChild variant="outline" className="gap-2 rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50">
      <Link to="/my-requests">View All Requests <ArrowRight aria-hidden="true" size={16} /></Link>
    </Button>
  </div>
  {callbackError && <p role="alert" className="mt-3 text-sm text-red-700">{callbackError} <button type="button" onClick={refreshCallbacks} className="font-semibold underline">Retry</button></p>}
  {!requests && !callbackError && <p role="status" className="mt-3 text-slate-600">Loading callback requests…</p>}
  {requests && accepted.length === 0 && <p className="mt-3 text-slate-600">Contact numbers appear here when a serviceman accepts your request.</p>}
  {accepted.length > 0 && <div className="mt-4 grid gap-4 lg:grid-cols-2">
    {accepted.slice(0, 4).map(request => <CallbackRequestCard key={request.id} request={request} />)}
  </div>}
</section>

<div
className={`grid grid-cols-1 gap-8 mt-10 ${canViewServicePosts ? "xl:grid-cols-3" : ""}`}
>

{/* ===================================================== */}
{/* PROFILE CARD */}
{/* ===================================================== */}

<div
className="
bg-white
rounded-[30px]
shadow-lg
p-8
"
>

<div className="flex flex-col items-center">

{

localStorage.getItem("user_photo")

?

(

<img

src={localStorage.getItem("user_photo")}

alt="Profile"

className="
w-28
h-28
rounded-full
border-4
border-blue-100
object-cover
shadow-lg
"

/>

)

:

(

<div
className="
w-28
h-28
rounded-full
bg-blue-600
text-white
flex
items-center
justify-center
text-4xl
font-bold
shadow-lg
"
>

{

(userName || "U")

.charAt(0)

.toUpperCase()

}

</div>

)

}

<h2
className="
text-2xl
font-bold
mt-5
"
>

{userName}

</h2>

</div>

<hr className="my-8"/>

<h3
className="
font-bold
text-lg
mb-5
"
>

Profile Completion

</h3>

<div className="space-y-5">

<div>

<div className="flex justify-between mb-2">

<span>

Google Account

</span>

<span className="text-green-600">

Connected

</span>

</div>

</div>

<div>

<div className="flex justify-between mb-2">

<span>

Mobile Number

</span>

<span
className={
profile?.phone
?
"text-green-600"
:
"text-orange-500"
}
>

{

profile?.phone

?

"Connected"

:

"Pending"

}

</span>

</div>

</div>

<div>

<div className="flex justify-between mb-2">

<span>

Address

</span>

<span
className={
profile?.address
?
"text-green-600"
:
"text-orange-500"
}
>

{

profile?.address

?

"Connected"

:

"Pending"

}

</span>

</div>

</div>

<div className="mt-6">

<div
className="
w-full
h-3
rounded-full
bg-gray-200
overflow-hidden
"
>

<div

className="
h-full
bg-blue-600
rounded-full
"

style={{
width:`${completion}%`
}}

/>

</div>

<p
className="
text-sm
text-gray-500
mt-3
"
>

{completion}% Completed

</p>

</div>

<button

onClick={() => navigate("/profile")}

className="
w-full
mt-8
bg-blue-600
hover:bg-blue-700
text-white
py-3
rounded-xl
font-semibold
transition
"

>

{

completion === 100

?

"Profile Complete ✓"

:

"Complete Profile"

}

</button>

</div>

</div>

{/* ===================================================== */}
{/* RECENT ACTIVITY */}
{/* ===================================================== */}

{canViewServicePosts && <div
className="
xl:col-span-2
bg-white
rounded-[30px]
shadow-lg
p-8
"
>

<div
className="
flex
justify-between
items-center
"
>

<div>

<h2
className="
text-2xl
font-bold
"
>

Recent Service Posts

</h2>

<p className="text-gray-500 mt-2">

Track review and publication of the services you offer.

</p>

</div>

<button
onClick={() => navigate("/job-submissions")}
className="
text-blue-600
font-semibold
"
>

View My Service Posts

</button>

</div>

<div className="mt-8 space-y-4">
{dashboard?.recent_jobs?.length ? dashboard.recent_jobs.map(job => (
  <button key={job.id} onClick={() => navigate(`/job-submissions/${job.id}`)} className="w-full text-left rounded-2xl bg-slate-50 hover:bg-blue-50 p-5">
    <span className="block font-semibold">{job.title || "Service offer"}</span>
    <span className="text-sm text-gray-600 capitalize">{postingStatus[job.status] || job.status}</span>
  </button>
)) : <p className="text-gray-600">Your service posts will appear here.</p>}
</div>
</div>}
</div>

{/* AI ASSISTANT + RECOMMENDED SERVICES */}
{/* ===================================================== */}

<div
className="
grid
grid-cols-1
xl:grid-cols-3
gap-8
mt-10
"
>

{/* ===================================================== */}
{/* AI ASSISTANT */}
{/* ===================================================== */}

<div
className="
xl:col-span-1
rounded-[30px]
bg-gradient-to-br
from-blue-700
via-indigo-700
to-slate-900
text-white
shadow-2xl
overflow-hidden
relative
p-8
"
>

<div className="absolute right-0 top-0 opacity-10">

<Sparkles size={220}/>

</div>

<div className="relative z-10">

<div className="flex items-center gap-3">

<Sparkles size={26}/>

<h2 className="text-2xl font-bold">

Find a Local Provider

</h2>

</div>

<p className="text-blue-100 mt-6 leading-8">

Choose a service and filter by district to find local professionals.

</p>

<button
onClick={() => navigate("/#all-services")}
className="
w-full
mt-8
bg-white
text-blue-700
font-semibold
py-3
rounded-2xl
hover:scale-105
transition
"
>

Browse Services

</button>

</div>

</div>

{/* ===================================================== */}
{/* RECOMMENDED SERVICES */}
{/* ===================================================== */}

<div
className="
xl:col-span-2
bg-white
rounded-[30px]
shadow-lg
p-8
"
>

<div className="flex justify-between items-center">

<div>

<h2 className="text-2xl font-bold">

Recommended Services

</h2>

<p className="text-gray-500 mt-2">

Popular categories around your location.

</p>

</div>

<button
onClick={()=>navigate("/")}

className="text-blue-600 font-semibold"

>

Explore All

</button>

</div>

<div
className="
grid
grid-cols-2
md:grid-cols-4
gap-6
mt-8
"
>

<div
onClick={()=>navigate("/category/home-daily-life?service=electrician")}

className="
cursor-pointer
rounded-2xl
bg-blue-50
hover:bg-blue-100
transition
p-6
text-center
"
>

<div className="text-5xl">

⚡

</div>

<h3 className="font-bold mt-4">

Electrician

</h3>

</div>

<div
onClick={()=>navigate("/category/home-daily-life?service=plumber")}

className="
cursor-pointer
rounded-2xl
bg-cyan-50
hover:bg-cyan-100
transition
p-6
text-center
"
>

<div className="text-5xl">

🚰

</div>

<h3 className="font-bold mt-4">

Plumber

</h3>

</div>

<div
onClick={()=>navigate("/category/home-daily-life?service=house_cleaning")}

className="
cursor-pointer
rounded-2xl
bg-green-50
hover:bg-green-100
transition
p-6
text-center
"
>

<div className="text-5xl">

🧹

</div>

<h3 className="font-bold mt-4">

Cleaning

</h3>

</div>

<div
onClick={()=>navigate("/category/transport-logistics?service=local_driver")}

className="
cursor-pointer
rounded-2xl
bg-orange-50
hover:bg-orange-100
transition
p-6
text-center
"
>

<div className="text-5xl">

🚗

</div>

<h3 className="font-bold mt-4">

Driver

</h3>

</div>

</div>



</div>

</div>

  {/* ===================================================== */}
{/* FOOTER */}
{/* ===================================================== */}

<div
className="
mt-12
rounded-[30px]
bg-white
shadow-lg
p-8
"
>

<div
className="
flex
flex-col
lg:flex-row
justify-between
items-center
gap-8
"
>

<div>

<h2
className="
text-2xl
font-bold
"
>

Thank you for choosing LinkList ❤️

</h2>

<p
className="
text-gray-500
mt-3
leading-7
max-w-2xl
"
>

We're building India's most trusted local service marketplace.
Every booking, callback and review helps improve the platform for
millions of customers and service providers.

</p>

</div>

<div className="flex gap-4">

<button

onClick={()=>navigate("/")}

className="
px-6
py-3
rounded-2xl
bg-blue-600
hover:bg-blue-700
text-white
font-semibold
transition
"

>

Explore Services

</button>

<button

onClick={()=>navigate("/saved-providers")}

className="
px-6
py-3
rounded-2xl
border
border-blue-600
text-blue-600
hover:bg-blue-50
font-semibold
transition
"

>

Saved Providers

</button>

</div>

</div>

</div>

{/* ===================================================== */}
{/* LOGOUT */}
{/* ===================================================== */}

<div
className="
flex
justify-center
mt-12
mb-12
"
>

<button

onClick={handleLogout}

className="
bg-red-600
hover:bg-red-700
text-white
font-semibold
px-10
py-4
rounded-2xl
shadow-lg
hover:shadow-xl
transition-all
duration-300
hover:scale-105
"

>

Logout

</button>

</div>
            </div>

        </div>

    );

};


export default AccountPage;
