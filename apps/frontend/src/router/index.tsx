import { Routes, Route } from "react-router-dom";
import { PageWrapper } from "@/components/layout/PageWrapper";
import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Dashboard from "@/pages/Dashboard";

export function AppRouter() {
    return (
        <Routes>
            <Route element={<PageWrapper />}>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/dashboard" element={<Dashboard />} />
            </Route>
        </Routes>
    );
}
