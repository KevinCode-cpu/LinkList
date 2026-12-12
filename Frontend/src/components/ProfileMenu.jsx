import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../firebase";
import { accountPath, clearSession } from "../lib/session";
import { useServicePostAccess } from "../lib/servicePostAccess";

export default function ProfileMenu() {

    const navigate = useNavigate();
    const { canViewServicePosts } = useServicePostAccess();
    const go = path => { setOpen(false); navigate(path); };

    const [open, setOpen] = useState(false);

    const menuRef = useRef(null);

    useEffect(() => {

        function handleClickOutside(e) {

            if (
                menuRef.current &&
                !menuRef.current.contains(e.target)
            ) {

                setOpen(false);

            }

        }

        document.addEventListener(
            "mousedown",
            handleClickOutside
        );

        return () =>
            document.removeEventListener(
                "mousedown",
                handleClickOutside
            );

    }, []);


    return (

        <div
            className="relative"
            ref={menuRef}
        >

            <button
                aria-label="Account menu"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className="
    w-11
    h-11
    rounded-full
    overflow-hidden
    border-2
    border-blue-500
    shadow-md
    hover:shadow-xl
    transition
    "
            >

                {
                    localStorage.getItem("user_photo") ? (

                        <img
                            src={localStorage.getItem("user_photo")}
                            alt="Profile"
                            className="
    w-full
    h-full
    object-cover
    "
                        />

                    ) : (

                        <div
                            className="
w-full
h-full
bg-blue-600
text-white
flex
items-center
justify-center
font-bold
text-lg
"
                        >

                            {
                                (localStorage.getItem("user_name") || "U")
                                    .charAt(0)
                                    .toUpperCase()
                            }

                        </div>

                    )}

            </button>

            {

                open && (

                    <div
                        className="
                        absolute
                        right-0
                        mt-3
                        w-64
                        bg-white
                        rounded-2xl
                        shadow-2xl
                        overflow-hidden
                        z-50
                        "
                    >
                        <div className="px-5 py-4 border-b">

                            <p className="font-bold">

                                {localStorage.getItem("user_name")}
                               
                            </p>

                        </div>
                        <button onClick={() => go(localStorage.getItem("is_admin") === "true" ? accountPath() : "/account")} className="w-full text-left px-5 py-4 hover:bg-gray-100">
                            {localStorage.getItem("is_admin") === "true" ? "Admin Dashboard" : "My Account"}
                        </button>
                        <button onClick={() => go("/saved-providers")} className="w-full text-left px-5 py-4 hover:bg-gray-100">Saved Providers</button>
                        <button onClick={() => go("/my-requests")} className="w-full text-left px-5 py-4 hover:bg-gray-100">My Callback Requests</button>
                        {canViewServicePosts && <button onClick={() => go("/job-submissions")} className="w-full text-left px-5 py-4 hover:bg-gray-100">My Service Posts</button>}
                        <button onClick={() => go("/profile")} className="w-full text-left px-5 py-4 hover:bg-gray-100">Edit Profile</button>
                        <button onClick={async () => {
                            clearSession();
                            try { await signOut(auth); } finally { window.location.replace("/"); }
                        }} className="w-full text-left px-5 py-4 text-red-700 hover:bg-gray-100">Log Out</button>

                    </div>

                )

            }

        </div>

    );

}
