import React, { useState, useEffect, useRef } from 'react';
import { Upload, FileBox, Clock, Users, List, Printer, BookOpen, AlertCircle, Info, LogOut, Phone, Key, Mail, Plus, X, FileText, Camera, Image as ImageIcon, ExternalLink, Download, Check, CheckCircle2, Trash2, Minus, Box } from 'lucide-react';

// =====================================================================
// 💡 Firebase 真正上線版設定（已升級 Email/Password 資安認證）
// =====================================================================
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCxs3vXfvzpePBCLq_Q4GpJ144Aa_W9ECs",
  authDomain: "bgca-mfc-3d.firebaseapp.com",
  projectId: "bgca-mfc-3d",
  storageBucket: "bgca-mfc-3d.firebasestorage.app",
  messagingSenderId: "364911301330",
  appId: "1:364911301330:web:f73ed3ba974e7969e9d30b",
  measurementId: "G-V538ZPXH7B"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const colPath = (name) => name;

export default function App() {
  const [fbUser, setFbUser] = useState(null);
  const [authError, setAuthError] = useState(null);
  
  const [authState, setAuthState] = useState('guest'); 
  const [loginMode, setLoginMode] = useState(null); 
  const [loginInput, setLoginInput] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [currentUser, setCurrentUser] = useState(null);
  
  const [students, setStudents] = useState([]);
  const [printers, setPrinters] = useState([]);
  const [jobs, setJobs] = useState([]);

  const [submissionType, setSubmissionType] = useState('link');
  const [newFileName, setNewFileName] = useState(''); 
  const [newNotes, setNewNotes] = useState('');
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [attachedImage, setAttachedImage] = useState(null); 
  const [hasUploadedToDrive, setHasUploadedToDrive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showStudentModal, setShowStudentModal] = useState(false);
  const [addMode, setAddMode] = useState('single');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentPhone, setNewStudentPhone] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const [jobToCancel, setJobToCancel] = useState(null);
  const [studentToDelete, setStudentToDelete] = useState(null);

  const imageInputRef = useRef(null);

  const GOOGLE_FORM_UPLOAD_LINK = "https://forms.gle/vKuz7SxM4zn7uFEx7"; 

  const showToast = (message, type = 'info') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type: 'info' }), 4000);
  };

  // 1. 處理系統認證：若已登入職員帳號則自動進入後台，否則使用匿名連線供學員使用
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFbUser(user);
        if (!user.isAnonymous) {
          setAuthState('admin');
        }
      } else {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.error("Auth Error:", err);
          setAuthError(err.message);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. 監聽雲端資料庫 + 完成打印 15 日後自動清理圖片
  useEffect(() => {
    if (!fbUser) return;

    const unsubJobs = onSnapshot(collection(db, colPath('jobs')), (snap) => {
      const data = snap.docs.map(d => ({ dbId: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
      
      const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;
      data.forEach(job => {
        if (job.attachedImage && job.status === 'completed' && job.completedAt && (Date.now() - job.completedAt > FIFTEEN_DAYS_MS)) {
          setDoc(doc(db, colPath('jobs'), job.dbId), { 
            ...job, 
            attachedImage: null,
            notes: (job.notes || "") + "\n\n[系統提示：圖片已於完成打印 15 日後自動清理，以釋放空間]" 
          }, { merge: true });
        }
      });
      setJobs(data);
    }, (error) => console.error(error));

    const unsubStudents = onSnapshot(collection(db, colPath('students')), (snap) => {
      const data = snap.docs.map(d => ({ dbId: d.id, ...d.data() }));
      setStudents(data);
    }, (error) => console.error(error));

    const unsubPrinters = onSnapshot(collection(db, colPath('printers')), (snap) => {
      if (!snap.empty) {
        const data = snap.docs.map(d => ({ dbId: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id));
        setPrinters(data);
      } else if (!fbUser.isAnonymous) {
        const initialPrinters = [
          { id: 'P1', name: '1號機', model: 'Bambu Lab P1S', size: '256 x 256 x 256 mm', status: 'available' },
          { id: 'P2', name: '2號機', model: 'Flashforge Adventurer 3 Series', size: '150 x 150 x 150 mm', status: 'printing' },
          { id: 'P3', name: '3號機', model: 'Flashforge Adventurer 3 Series', size: '150 x 150 x 150 mm', status: 'maintenance' }
        ];
        initialPrinters.forEach(p => setDoc(doc(db, colPath('printers'), p.id), p));
      }
    }, (error) => console.error(error));

    return () => { unsubJobs(); unsubStudents(); unsubPrinters(); };
  }, [fbUser]);

  useEffect(() => {
    if (authState === 'user' && currentUser) {
      const updatedUser = students.find(s => s.phone === currentUser.phone);
      if (updatedUser) setCurrentUser(updatedUser);
    }
  }, [students, authState]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (loginMode === 'adminLogin') {
      if (!adminEmail.trim() || !adminPassword) {
        setLoginError('❌ 請輸入職員電郵及密碼');
        return;
      }
      setIsLoggingIn(true);
      try {
        await signInWithEmailAndPassword(auth, adminEmail.trim(), adminPassword);
        setAuthState('admin');
        setLoginMode(null);
        setAdminPassword('');
        showToast('✅ 成功通過 Firebase 安全認證登入', 'success');
      } catch (err) {
        console.error("Admin Login Error:", err);
        setLoginError('❌ 職員電郵或密碼錯誤');
      } finally {
        setIsLoggingIn(false);
      }
    } else if (loginMode === 'userLogin') {
      const student = students.find(s => s.phone === loginInput.trim());
      if (student) {
        setCurrentUser(student);
        setAuthState('user');
        setLoginMode(null);
        setLoginInput('');
        showToast(`歡迎回來，${student.name}`, 'success');
      } else {
        setLoginError('❌ 找不到此電話號碼，請向職員查詢。');
      }
    }
  };

  const handleLogout = async () => {
    if (authState === 'admin') {
      await signOut(auth); // 登出職員帳號後，onAuthStateChanged 會自動切回匿名連線
    }
    setAuthState('guest');
    setCurrentUser(null);
    showToast('已安全登出', 'info');
  };

  // 智能圖片壓縮（解決 iPad 高清相片超過 Firestore 1MB 限制導致失敗的問題）
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 1000;
        let width = img.width;
        let height = img.height;
        if (width > height && width > MAX_DIM) { height *= MAX_DIM / width; width = MAX_DIM; } 
        else if (height > MAX_DIM) { width *= MAX_DIM / height; height = MAX_DIM; }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const MAX_CHARS = 750000;
        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_CHARS && quality > 0.25) {
          quality -= 0.15;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        setAttachedImage(dataUrl);
      };
      img.onerror = () => showToast("❌ 圖片讀取失敗，請嘗試重新拍攝或選擇其他相片", "error");
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = ''; 
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (submissionType === 'link' && !newFileName.trim()) { showToast("請貼上模型連結！", "error"); return; }
    if (submissionType === 'tinkercad' && !newFileName.trim()) { showToast("請填寫 Tinkercad 作品名稱！", "error"); return; }
    if (submissionType === 'upload' && !hasUploadedToDrive) { showToast("請先確認您已成功上傳檔案至 Google Form！", "error"); return; }
    if (submissionType === 'image' && !attachedImage) { showToast("請拍攝或選擇一張相片！", "error"); return; }
    if (!selectedPrinter) { showToast("請選擇你想使用的打印機！", "error"); return; }
    if (currentUser.quota <= 0) return;

    setIsSubmitting(true);
    try {
      const printerInfo = printers.find(p => p.id === selectedPrinter);
      const jobId = `JOB-${Math.floor(Math.random() * 10000)}`;
      let submissionInfo = '';
      if (submissionType === 'link') submissionInfo = newFileName;
      else if (submissionType === 'tinkercad') submissionInfo = newFileName;
      else if (submissionType === 'upload') submissionInfo = "已上傳檔案至 Google Drive";
      
      const newJob = {
        id: jobId, userName: currentUser.name, userPhone: currentUser.phone, submissionType,
        fileName: submissionInfo, attachedImage, printerId: printerInfo.id, printerName: printerInfo.name,
        status: 'pending', notes: newNotes, date: new Date().toISOString().split('T')[0], createdAt: Date.now()
      };
      
      await setDoc(doc(db, colPath('jobs'), jobId), newJob);
      setNewFileName(''); setNewNotes(''); setAttachedImage(null); setHasUploadedToDrive(false); setSelectedPrinter('');
      showToast("✅ 成功提交列印申請！", "success");

      fetch("https://formsubmit.co/ajax/bobby.pk.yau@bgca.org.hk", {
        method: "POST",
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
            "系統提示": "有學員提交了新的 3D 打印申請！請登入系統後台查看。",
            "學員姓名": currentUser.name,
            "聯絡電話": currentUser.phone,
            "單號": jobId,
            "提交方式": submissionType === 'tinkercad' ? `Tinkercad 設計 (${submissionInfo})` : submissionType,
            "選用機台": printerInfo.name,
            "備註留言": newNotes || "(無)"
        })
      }).catch(err => console.log("通知發送失敗", err));

    } catch (error) {
      console.error("提交失敗:", error);
      showToast("提交失敗，請檢查網絡或稍後再試！", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmCancelJob = async (jobId) => {
    try {
      await deleteDoc(doc(db, colPath('jobs'), jobId));
      showToast('✅ 已成功取消申請', 'success');
      setJobToCancel(null);
    } catch (err) { showToast('❌ 取消失敗', 'error'); }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    if (!newStudentName || !newStudentPhone) return;
    const expiryDate = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0];
    await setDoc(doc(db, colPath('students'), newStudentPhone), {
      id: newStudentPhone, name: newStudentName, phone: newStudentPhone, quota: 20, expiry: expiryDate, createdAt: Date.now()
    });
    setNewStudentName(''); setNewStudentPhone('');
    showToast('✅ 學員新增成功！', 'success');
  };

  const handleBatchAddStudent = async (e) => {
    e.preventDefault();
    if (!batchInput.trim()) return;
    const lines = batchInput.split('\n');
    const expiryDate = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0];
    let successCount = 0;
    for (let line of lines) {
      if (!line.trim()) continue;
      const parts = line.split(/[,\t]+/).map(s => s.trim());
      if (parts.length >= 2 && parts[0] && parts[1]) {
        await setDoc(doc(db, colPath('students'), parts[1]), {
          id: parts[1], name: parts[0], phone: parts[1], quota: 20, expiry: expiryDate, createdAt: Date.now()
        });
        successCount++;
      }
    }
    setBatchInput(''); showToast(`✅ 成功批量新增 ${successCount} 名學員！`, 'success');
  };

  const handleExportStudentsCSV = () => {
    if (students.length === 0) { showToast("暫無學員資料可匯出", "info"); return; }
    const headers = ["學員姓名", "電話號碼", "剩餘Quota", "到期日"];
    const rows = students.map(s => [s.name, s.phone, s.quota, s.expiry]);
    const csvContent = "\uFEFF" + [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `BGCA_3D學員名單備份_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("✅ 已下載學員名單 CSV 備份！", "success");
  };

  const handleAdjustQuota = async (student, change) => {
    const newQuota = Math.max(0, student.quota + change);
    await setDoc(doc(db, colPath('students'), student.id), { ...student, quota: newQuota });
    showToast(`已調整為 ${newQuota} 次`, 'success');
  };

  const confirmDeleteStudent = async (studentId) => {
    try {
      await deleteDoc(doc(db, colPath('students'), studentId));
      showToast('✅ 已成功刪除', 'success');
      setStudentToDelete(null);
    } catch (err) { showToast('❌ 刪除失敗', 'error'); }
  };

  const changeJobStatus = async (job, newStatus) => {
    const updatedJob = { ...job, status: newStatus };
    if (newStatus === 'completed') {
      updatedJob.completedAt = Date.now();
    }
    await setDoc(doc(db, colPath('jobs'), job.dbId), updatedJob);
    const student = students.find(s => s.phone === job.userPhone);
    if (!student) return;
    if (job.status === 'pending' && newStatus === 'approved') await setDoc(doc(db, colPath('students'), student.id), { ...student, quota: student.quota - 1 });
    if (newStatus === 'rejected' && job.status !== 'pending') await setDoc(doc(db, colPath('students'), student.id), { ...student, quota: student.quota + 1 });
  };

  const changePrinterStatus = async (printer, newStatus) => {
    await setDoc(doc(db, colPath('printers'), printer.dbId), { ...printer, status: newStatus });
  };

  const getJobStatusBadge = (status) => {
    const badges = {
      pending: <span className="px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-bold whitespace-nowrap">🟡 待處理</span>,
      approved: <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold whitespace-nowrap">🔵 排隊中</span>,
      printing: <span className="px-3 py-1 bg-purple-100 text-purple-800 rounded-full text-xs font-bold whitespace-nowrap">🟣 打印中</span>,
      ready: <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold whitespace-nowrap">🟢 可領取</span>,
      completed: <span className="px-3 py-1 bg-stone-200 text-stone-700 rounded-full text-xs font-bold whitespace-nowrap">✅ 已完成</span>,
      rejected: <span className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-xs font-bold whitespace-nowrap">🔴 退回修改</span>,
      failed: <span className="px-3 py-1 bg-orange-200 text-orange-900 rounded-full text-xs font-bold whitespace-nowrap">🟠 失敗(照扣)</span>
    };
    return badges[status];
  };

  const getPrinterStatusBadge = (status) => {
    const badges = {
      available: <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-md text-xs font-bold flex items-center gap-1 whitespace-nowrap"><div className="w-2 h-2 rounded-full bg-emerald-500"></div> 可使用</span>,
      printing: <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded-md text-xs font-bold flex items-center gap-1 whitespace-nowrap"><div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></div> 打印中</span>,
      maintenance: <span className="px-2 py-1 bg-red-100 text-red-700 rounded-md text-xs font-bold flex items-center gap-1 whitespace-nowrap"><div className="w-2 h-2 rounded-full bg-red-500"></div> 維修中</span>
    };
    return badges[status];
  };

  if (authError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAF9] p-4 text-center">
        <AlertCircle size={48} className="text-red-500 mb-4" />
        <h2 className="text-xl font-bold text-stone-800 mb-2">Firebase 設置錯誤或未啟用匿名登入</h2>
        <p className="text-stone-600 mb-6 max-w-md">無法連接到您的 Firebase 資料庫。<br/>請確保您已經在 Firebase Console 的 <b>Authentication</b> 中啟用了 <b>Anonymous (匿名登入)</b> 功能。</p>
        <p className="text-xs text-stone-400 font-mono bg-stone-100 p-3 rounded-lg break-all text-left">{authError}</p>
      </div>
    );
  }

  if (!fbUser) return <div className="min-h-screen flex items-center justify-center bg-[#FAFAF9] font-bold text-stone-500 animate-pulse">載入系統中...</div>;

  return (
    <div className="min-h-screen bg-[#FAFAF9] font-sans text-stone-800 pb-12 relative">
      {toast.show && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-lg font-bold text-sm flex items-center gap-2 animate-in slide-in-from-top fade-in duration-300 ${toast.type === 'error' ? 'bg-red-500 text-white' : toast.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-stone-800 text-white'}`}>
          {toast.type === 'success' && <Check size={16} />}
          {toast.type === 'error' && <AlertCircle size={16} />}
          {toast.type === 'info' && <Info size={16} />}
          {toast.message}
        </div>
      )}

      {authState === 'guest' ? (
        <div className="flex items-center justify-center p-4 min-h-screen">
          <div className="bg-white p-8 rounded-3xl shadow-lg border border-stone-100 max-w-md w-full text-center">
            <div className="bg-amber-100 p-4 rounded-full text-amber-600 inline-block mb-4">
              <FileBox size={40} />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-stone-800 mb-1 leading-tight">BGCA 美孚青少年綜合服務中心</h1>
            <p className="text-stone-500 font-medium mb-8">3D打印自助系統</p>

            {!loginMode ? (
              <div className="space-y-3">
                <button onClick={() => setLoginMode('userLogin')} className="w-full bg-amber-500 text-white font-bold py-3 px-4 rounded-xl hover:bg-amber-600 transition shadow-sm flex justify-center items-center gap-2">
                  🧑‍🎓 學員登入
                </button>
                <button onClick={() => setLoginMode('adminLogin')} className="w-full bg-stone-800 text-white font-bold py-3 px-4 rounded-xl hover:bg-stone-700 transition shadow-sm flex justify-center items-center gap-2">
                  👨‍💼 職員登入
                </button>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4 text-left animate-in fade-in zoom-in duration-200">
                {loginMode === 'adminLogin' ? (
                  <>
                    <div>
                      <label className="block text-sm font-bold text-stone-700 mb-2">職員電郵</label>
                      <div className="relative">
                        <Mail size={18} className="absolute left-3 top-3.5 text-stone-400" />
                        <input 
                          type="email"
                          required
                          className="w-full border-2 border-stone-200 rounded-xl py-3 pl-10 pr-4 outline-none focus:border-amber-500 transition"
                          placeholder="例如: bobby.pk.yau@bgca.org.hk"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          autoFocus
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-stone-700 mb-2">職員密碼</label>
                      <div className="relative">
                        <Key size={18} className="absolute left-3 top-3.5 text-stone-400" />
                        <input 
                          type="password"
                          required
                          className="w-full border-2 border-stone-200 rounded-xl py-3 pl-10 pr-4 outline-none focus:border-amber-500 transition"
                          placeholder="請輸入密碼"
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-sm font-bold text-stone-700 mb-2">輸入登記電話號碼</label>
                    <div className="relative">
                      <Phone size={18} className="absolute left-3 top-3.5 text-stone-400" />
                      <input 
                        type="tel"
                        className="w-full border-2 border-stone-200 rounded-xl py-3 pl-10 pr-4 outline-none focus:border-amber-500 transition"
                        placeholder="例如: 98765432"
                        value={loginInput}
                        onChange={(e) => setLoginInput(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </div>
                )}
                {loginError && <p className="text-red-500 text-sm font-bold mt-2">{loginError}</p>}
                <div className="flex gap-2">
                  <button type="button" onClick={() => {setLoginMode(null); setLoginError('');}} className="flex-1 bg-stone-100 text-stone-600 font-bold py-3 rounded-xl hover:bg-stone-200 transition">返回</button>
                  <button type="submit" disabled={isLoggingIn} className="flex-1 bg-amber-500 text-white font-bold py-3 rounded-xl hover:bg-amber-600 transition shadow-sm disabled:bg-stone-300">
                    {isLoggingIn ? '驗證中...' : '登入'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : (
      <>
        <header className="bg-white shadow-sm p-4 flex justify-between items-center border-b-4 border-amber-500 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="bg-amber-100 p-2 rounded-xl text-amber-600 hidden sm:block">
              <FileBox size={24} />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-stone-800 tracking-wide flex items-center gap-2">
                BGCA 美孚青少年綜合服務中心
                {authState === 'admin' && <span className="bg-stone-800 text-white text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider hidden sm:inline-block">Admin</span>}
              </h1>
              <p className="text-xs text-amber-600 font-medium">3D打印自助系統</p>
            </div>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0">
            <div className="hidden md:block text-right">
              <p className="text-xs text-stone-500 font-bold">登入身份</p>
              <p className="text-sm font-extrabold text-stone-800">{authState === 'admin' ? (fbUser?.email || '系統管理員') : currentUser?.name}</p>
            </div>
            <button onClick={handleLogout} className="flex items-center gap-2 bg-stone-100 text-stone-600 px-3 sm:px-4 py-2 rounded-full text-sm font-bold hover:bg-stone-200 transition">
              <LogOut size={16} /> <span className="hidden sm:inline">登出</span>
            </button>
          </div>
        </header>

        <main className="max-w-5xl mx-auto p-4 sm:p-6 mt-4">
          {authState === 'user' ? (
            <div className="space-y-8">
              <div className="bg-gradient-to-br from-amber-50 to-orange-50 p-6 sm:p-8 rounded-3xl shadow-sm border border-amber-100 flex flex-col md:flex-row justify-between items-center gap-6">
                <div>
                  <h2 className="text-3xl font-extrabold text-stone-800 mb-2">你好，{currentUser?.name} 👋</h2>
                  <p className="text-stone-600">準備好實現你的創意了嗎？請確認檔案大小及機器狀態。</p>
                </div>
                <div className="flex gap-3 w-full md:w-auto">
                  <div className="bg-white/80 backdrop-blur p-4 rounded-2xl text-center flex-1 md:min-w-[130px] shadow-sm border border-white">
                    <p className="text-sm text-amber-700 font-bold mb-1">剩餘打印機會</p>
                    <p className="text-4xl font-extrabold text-amber-600">{currentUser?.quota} <span className="text-lg text-amber-800/60">次</span></p>
                  </div>
                  <div className="bg-white/80 backdrop-blur p-4 rounded-2xl text-center flex-1 md:min-w-[130px] shadow-sm border border-white">
                    <p className="text-sm text-stone-500 font-bold mb-1">服務到期日</p>
                    <p className="text-lg font-bold text-stone-700 mt-2">{currentUser?.expiry}</p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2 px-1">
                  <Printer size={20} className="text-amber-500" /> 現場打印機狀態
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {printers.map(printer => (
                    <div key={printer.id} className="bg-white p-4 rounded-2xl shadow-sm border border-stone-100 flex flex-col justify-between hover:border-amber-200 transition">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h4 className="font-bold text-stone-800">{printer.name}</h4>
                          <p className="text-xs text-stone-500">{printer.model}</p>
                        </div>
                        {getPrinterStatusBadge(printer.status)}
                      </div>
                      <div className="bg-stone-50 rounded-lg p-2 text-xs text-stone-600 flex items-center gap-2">
                        <AlertCircle size={14} className="text-stone-400 flex-shrink-0" />
                        <span>最大列印尺寸: <span className="font-semibold text-stone-700">{printer.size}</span></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid lg:grid-cols-5 gap-8">
                <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-stone-100 h-fit">
                  <h3 className="text-xl font-bold text-stone-800 mb-6 flex items-center gap-2">
                    <Upload size={22} className="text-amber-500"/> 提交打印申請
                  </h3>
                  
                  <form onSubmit={handleUpload} className="space-y-6">
                    <div>
                      <label className="block text-sm font-bold text-stone-700 mb-3">1. 選擇提供模型的方式</label>
                      <div className="flex flex-col gap-2">
                        <button type="button" onClick={() => { setSubmissionType('link'); setNewFileName(''); }} className={`p-3 rounded-xl border-2 text-left text-sm font-bold transition flex items-center justify-between ${submissionType === 'link' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-stone-100 bg-stone-50 text-stone-600 hover:border-stone-200'}`}>
                          <span className="flex items-center gap-2">🔗 網上模型連結</span>
                          {submissionType === 'link' && <CheckCircle2 size={18} className="text-amber-500"/>}
                        </button>
                        <button type="button" onClick={() => { setSubmissionType('tinkercad'); setNewFileName(''); }} className={`p-3 rounded-xl border-2 text-left text-sm font-bold transition flex items-center justify-between ${submissionType === 'tinkercad' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-stone-100 bg-stone-50 text-stone-600 hover:border-stone-200'}`}>
                          <span className="flex items-center gap-2">🧊 Tinkercad 設計</span>
                          {submissionType === 'tinkercad' && <CheckCircle2 size={18} className="text-amber-500"/>}
                        </button>
                        <button type="button" onClick={() => setSubmissionType('upload')} className={`p-3 rounded-xl border-2 text-left text-sm font-bold transition flex items-center justify-between ${submissionType === 'upload' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-stone-100 bg-stone-50 text-stone-600 hover:border-stone-200'}`}>
                          <span className="flex items-center gap-2">📁 上傳 3D 檔案 (支援大檔)</span>
                          {submissionType === 'upload' && <CheckCircle2 size={18} className="text-amber-500"/>}
                        </button>
                        <button type="button" onClick={() => setSubmissionType('image')} className={`p-3 rounded-xl border-2 text-left text-sm font-bold transition flex items-center justify-between ${submissionType === 'image' ? 'border-amber-500 bg-amber-50 text-amber-700' : 'border-stone-100 bg-stone-50 text-stone-600 hover:border-stone-200'}`}>
                          <span className="flex items-center gap-2">📸 拍攝或上載相片</span>
                          {submissionType === 'image' && <CheckCircle2 size={18} className="text-amber-500"/>}
                        </button>
                      </div>
                    </div>

                    <div className="bg-white p-4 rounded-xl border-2 border-stone-100">
                      {submissionType === 'link' && (
                        <div className="animate-in fade-in">
                          <label className="block text-xs font-bold text-stone-500 mb-2">請貼上模型連結</label>
                          <input type="text" placeholder="如：Thingiverse 網址..." className="w-full border border-stone-200 rounded-lg py-2 px-3 focus:border-amber-400 focus:ring-0 outline-none transition text-sm" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} />
                        </div>
                      )}
                      {submissionType === 'tinkercad' && (
                        <div className="animate-in fade-in">
                          <label className="block text-xs font-bold text-stone-500 mb-2">請填寫你想打印的 Tinkercad 作品名稱</label>
                          <input type="text" placeholder="例如：我的恐龍鎖匙扣 / Amazing T-Rex..." className="w-full border border-stone-200 rounded-lg py-2 px-3 focus:border-amber-400 focus:ring-0 outline-none transition text-sm" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} />
                        </div>
                      )}
                      {submissionType === 'upload' && (
                        <div className="animate-in fade-in space-y-3">
                          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-sm text-blue-800">
                            <p className="font-bold flex items-center gap-1 mb-1"><Info size={16}/> 確保伺服器穩定，請：</p>
                            <ol className="list-decimal pl-5 space-y-1 mt-2 text-xs">
                              <li>點擊下方按鈕前往 Google Form</li>
                              <li>在 Form 內上傳你的 `.stl` 等檔案</li>
                              <li>完成後回到這裡打剔確認</li>
                            </ol>
                          </div>
                          <a href={GOOGLE_FORM_UPLOAD_LINK} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full bg-blue-600 text-white font-bold py-2.5 rounded-lg hover:bg-blue-700 transition shadow-sm text-sm">
                            <ExternalLink size={16} /> 去 Google Form 上傳檔案
                          </a>
                          <label className="flex items-start gap-2 mt-4 p-2 bg-stone-50 rounded-lg cursor-pointer border border-stone-200 hover:bg-stone-100">
                            <input type="checkbox" className="mt-0.5 accent-amber-500 w-4 h-4" checked={hasUploadedToDrive} onChange={(e) => setHasUploadedToDrive(e.target.checked)} />
                            <span className="text-sm font-bold text-stone-700">我確認已經在 Google Form 成功上傳檔案。</span>
                          </label>
                        </div>
                      )}
                      {submissionType === 'image' && (
                        <div className="animate-in fade-in">
                           <button type="button" onClick={() => imageInputRef.current.click()} className="w-full bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold py-3 rounded-lg transition flex items-center justify-center gap-2 text-sm border border-stone-200">
                            <Camera size={18} className="text-blue-600"/> 點擊拍攝 或 選擇相片
                          </button>
                          <input type="file" ref={imageInputRef} className="hidden" accept="image/*" onChange={handleImageChange} />
                          
                          <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 shadow-sm">
                            <p className="font-bold flex items-center gap-1 mb-1">📱 雙重確認提示：</p>
                            <p className="text-xs mb-2">上載相片後，請同時將相片 WhatsApp 傳送給 Bobby Sir (62632108)，方便跟進細節。</p>
                            <a href="https://wa.me/85262632108" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center w-full bg-emerald-600 text-white font-bold py-2 rounded-lg hover:bg-emerald-700 transition">
                              💬 點擊快速打開 WhatsApp
                            </a>
                          </div>

                          {attachedImage && (
                            <div className="mt-4 relative group w-fit mx-auto">
                              <img src={attachedImage} alt="Preview" className="w-32 h-32 object-cover rounded-xl border-2 border-stone-200 shadow-sm" />
                              <button type="button" onClick={() => setAttachedImage(null)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow hover:bg-red-600 transition"><X size={14}/></button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="bg-stone-50 border border-stone-200 p-4 rounded-xl">
                      <label className="block text-sm font-bold text-stone-700 mb-2">🖨️ 2. 想使用哪一部機？</label>
                      <select value={selectedPrinter} onChange={(e) => setSelectedPrinter(e.target.value)} className="w-full border-2 border-stone-200 rounded-lg py-2 px-3 focus:border-amber-400 focus:ring-0 outline-none transition bg-white text-sm text-stone-700 font-medium">
                        <option value="" disabled>請選擇機台...</option>
                        {printers.map(p => <option key={p.id} value={p.id}>{p.name} ({p.model})</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-stone-700 mb-2">📝 3. 備註 (尺寸是？)</label>
                      <textarea placeholder={`例如：請幫忙加支撐，我想要的長闊高大約是 5x5x5 cm...\n\n⚠️ 提醒：如果附上設計檔／圖片，請務必在此填寫其檔案名稱。`} className="w-full border-2 border-stone-100 rounded-xl p-3 focus:border-amber-400 focus:ring-0 outline-none transition bg-stone-50 focus:bg-white text-sm" rows="4" value={newNotes} onChange={(e) => setNewNotes(e.target.value)}></textarea>
                      <p className="text-xs text-amber-700 font-bold mt-2 flex items-center gap-1.5 bg-amber-50 p-2 rounded-lg border border-amber-100">
                        <Info size={14} className="text-amber-500 flex-shrink-0"/> 提示：本中心統一使用「白色」列印。
                      </p>
                    </div>

                    <button type="submit" disabled={currentUser?.quota <= 0 || isSubmitting} className="w-full bg-amber-500 text-white font-bold py-3.5 px-4 rounded-xl hover:bg-amber-600 transition shadow-md disabled:bg-stone-300 disabled:shadow-none flex justify-center items-center gap-2 text-lg">
                      {isSubmitting ? <span className="flex items-center gap-2"><Upload className="animate-bounce" size={20} /> 提交中...</span> : (currentUser?.quota > 0 ? '正式提交打印申請' : 'Quota 已用盡')}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-3 space-y-8">
                  <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-stone-100">
                    <h3 className="text-xl font-bold text-stone-800 mb-6 flex items-center gap-2">
                      <Clock size={22} className="text-amber-500" /> 我的打印進度
                    </h3>
                    <div className="space-y-4">
                      {jobs.filter(j => j.userPhone === currentUser?.phone).map(job => (
                        <div key={job.id} className="border border-stone-100 bg-stone-50/50 p-4 rounded-2xl hover:bg-stone-50 transition">
                          <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                            {job.attachedImage && (
                              <div className="flex-shrink-0">
                                <img src={job.attachedImage} alt="Attachment" className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded-xl border border-stone-200 shadow-sm" />
                              </div>
                            )}
                            <div className="flex-1 w-full">
                              {job.submissionType === 'link' && <p className="font-bold text-blue-600 break-all text-sm mb-1">{job.fileName}</p>}
                              {job.submissionType === 'tinkercad' && <p className="text-xs font-bold text-purple-700 bg-purple-100 w-fit px-2.5 py-1 rounded-md mb-2 flex items-center gap-1 border border-purple-200"><Box size={12}/> Tinkercad 作品：{job.fileName}</p>}
                              {job.submissionType === 'upload' && <p className="text-xs font-bold text-emerald-700 bg-emerald-100 w-fit px-2.5 py-1 rounded-md mb-2 flex items-center gap-1 border border-emerald-200"><CheckCircle2 size={12}/> 已上傳至 Google Form</p>}
                              {job.submissionType === 'image' && <p className="font-bold text-stone-700 text-sm mb-1 flex items-center gap-1"><ImageIcon size={14}/> 圖片要求</p>}
                              {job.printerName && <p className="text-xs font-bold text-blue-600 mt-1 flex items-center gap-1 bg-blue-50 w-fit px-2 py-1 rounded border border-blue-100"><Printer size={12}/> 選用：{job.printerName}</p>}
                              {job.notes && <p className="text-sm text-stone-600 mt-2 mb-1 whitespace-pre-wrap break-all bg-white p-2.5 rounded-lg border border-stone-100">{job.notes}</p>}
                              <p className="text-xs text-stone-400 mt-2 flex items-center gap-2 font-mono"><span>單號: {job.id}</span> • <span>{job.date}</span></p>
                            </div>
                            <div className="text-right whitespace-nowrap pt-1 sm:pt-0 flex flex-col items-end gap-2">
                              {getJobStatusBadge(job.status)}
                              {job.status === 'pending' && (
                                jobToCancel === job.dbId ? (
                                  <div className="mt-2 flex flex-col items-end gap-1.5 animate-in slide-in-from-right fade-in bg-white p-2 rounded-lg border border-red-100 shadow-sm">
                                    <span className="text-xs font-bold text-red-500">確定刪除紀錄？</span>
                                    <div className="flex gap-2">
                                      <button onClick={() => setJobToCancel(null)} className="px-2.5 py-1 text-xs font-bold rounded-md bg-stone-100 text-stone-600 hover:bg-stone-200 transition">返回</button>
                                      <button onClick={() => confirmCancelJob(job.dbId)} className="px-2.5 py-1 text-xs font-bold rounded-md bg-red-500 text-white hover:bg-red-600 transition shadow-sm">確定</button>
                                    </div>
                                  </div>
                                ) : (
                                  <button onClick={() => setJobToCancel(job.dbId)} className="text-xs text-stone-500 hover:text-red-600 font-bold underline underline-offset-2 mt-1">取消申請</button>
                                )
                              )}
                            </div>
                          </div>
                          {job.status === 'ready' && (
                            <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-sm font-bold flex items-start gap-2 animate-in fade-in">
                              <Info size={18} className="flex-shrink-0 mt-0.5" />
                              <p>請自行在中心開放時間前往櫃檯，向當值職員取回作品，謝謝！</p>
                            </div>
                          )}
                        </div>
                      ))}
                      {jobs.filter(j => j.userPhone === currentUser?.phone).length === 0 && (
                         <p className="text-stone-400 text-sm text-center py-6 bg-stone-50 rounded-2xl border border-stone-100 border-dashed">尚無打印紀錄，快來提交你的第一個作品吧！</p>
                      )}
                    </div>
                  </div>
                  
                  <div className="bg-orange-50 border border-orange-100 p-6 rounded-3xl text-left">
                    <h3 className="text-md font-bold text-orange-800 mb-4 flex items-center gap-2 justify-start"><BookOpen size={18} /> 使用守則及須知</h3>
                    <ul className="text-sm text-orange-900/80 space-y-3 pl-6 list-decimal font-medium text-left">
                      <li className="pl-1">每位學員完成課程後獲分配 <strong className="text-orange-700">20 次</strong>列印機會，有效期為一年。</li>
                      <li className="pl-1">請確認檔案尺寸不超出以上列表的打印機最大限制。</li>
                      <li className="pl-1">提交檔案後需待職員審批，批准排隊後才會正式扣減機會。</li>
                      <li className="pl-1">創客精神包含從失敗中學習：<strong className="text-orange-700">如機器運作中途發生意外（炒車），將不獲退回額度</strong>。</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              <div className="flex justify-between items-end border-b border-stone-200 pb-4">
                <div>
                  <h2 className="text-2xl font-extrabold text-stone-800">職員控制台</h2>
                  <p className="text-stone-500 font-medium">管理學員任務及打印機狀態</p>
                </div>
                <button onClick={() => setShowStudentModal(true)} className="flex items-center gap-2 bg-stone-800 text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-stone-700 transition shadow-sm">
                  <Users size={16} /> 管理學員名單
                </button>
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100">
                <h3 className="font-bold text-stone-800 mb-4 flex items-center gap-2"><Printer size={20} className="text-amber-500" /> 打印機狀態管理</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {printers.map(printer => (
                    <div key={printer.id} className="border border-stone-200 rounded-2xl p-4">
                      <div className="flex justify-between items-center mb-3">
                        <span className="font-bold text-stone-800">{printer.name}</span>
                        {getPrinterStatusBadge(printer.status)}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => changePrinterStatus(printer, 'available')} className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-stone-50 border border-stone-200 hover:bg-emerald-50 text-stone-600 hover:text-emerald-700 transition">可用</button>
                        <button onClick={() => changePrinterStatus(printer, 'printing')} className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-stone-50 border border-stone-200 hover:bg-amber-50 text-stone-600 hover:text-amber-700 transition">使用中</button>
                        <button onClick={() => changePrinterStatus(printer, 'maintenance')} className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-stone-50 border border-stone-200 hover:bg-red-50 text-stone-600 hover:text-red-700 transition">維修</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-stone-100 overflow-hidden">
                <div className="p-5 bg-stone-50/80 border-b border-stone-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <List size={20} className="text-stone-600" />
                    <h3 className="font-bold text-stone-800">所有打印任務列表</h3>
                  </div>
                  <a href="https://drive.google.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs font-bold bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg hover:bg-blue-200 transition">
                     <ExternalLink size={14}/> 前往 Drive 尋找檔案
                  </a>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white text-stone-500 text-sm border-b border-stone-100">
                        <th className="p-4 pl-6 font-bold whitespace-nowrap">單號 & 日期</th>
                        <th className="p-4 font-bold whitespace-nowrap">學員</th>
                        <th className="p-4 font-bold">檔案狀態 / 連結 / 備註</th>
                        <th className="p-4 font-bold whitespace-nowrap">處理狀態</th>
                        <th className="p-4 pr-6 font-bold text-center whitespace-nowrap">操作</th>
                      </tr>
                    </thead>
                    <tbody className="text-sm">
                      {jobs.map(job => (
                        <tr key={job.id} className="border-b border-stone-50 hover:bg-stone-50/50 transition">
                          <td className="p-4 pl-6 align-top whitespace-nowrap">
                            <p className="font-bold text-stone-800">{job.id}</p>
                            <p className="text-xs text-stone-400 mt-1 font-mono">{job.date}</p>
                          </td>
                          <td className="p-4 font-bold text-stone-700 align-top whitespace-nowrap">
                            {job.userName}
                            {job.printerName && <p className="text-xs text-blue-600 mt-2 font-bold bg-blue-50 py-1 px-2 rounded-lg border border-blue-100">指定：{job.printerName}</p>}
                          </td>
                          <td className="p-4 min-w-[250px] max-w-[400px] align-top">
                            {job.submissionType === 'link' && <p className="text-blue-600 font-bold break-all mb-2 hover:underline"><a href={job.fileName} target="_blank" rel="noopener noreferrer">{job.fileName}</a></p>}
                            {job.submissionType === 'tinkercad' && <p className="text-purple-700 text-xs font-bold flex items-center gap-1.5 mb-3 bg-purple-50 p-2 rounded-lg w-fit border border-purple-200 shadow-sm"><Box size={16}/> Tinkercad 作品：{job.fileName}</p>}
                            {job.submissionType === 'upload' && <p className="text-emerald-700 text-xs font-bold flex items-center gap-1.5 mb-3 bg-emerald-50 p-2 rounded-lg w-fit border border-emerald-200 shadow-sm"><CheckCircle2 size={16}/> 學員回報：已上傳至 Google Drive</p>}
                            {job.attachedImage && <div className="mb-3"><img src={job.attachedImage} alt="User upload" className="max-w-[120px] h-auto rounded-lg border border-stone-200 shadow-sm" /></div>}
                            {job.notes && (
                              <div className="bg-stone-50 p-3 rounded-xl border border-stone-100 relative mt-2">
                                <span className="absolute -top-2 left-3 bg-stone-50 px-1 text-[10px] font-bold text-stone-400">備註留言</span>
                                <p className="text-sm text-stone-700 whitespace-pre-wrap break-all mt-1">{job.notes}</p>
                              </div>
                            )}
                          </td>
                          <td className="p-4 align-top">{getJobStatusBadge(job.status)}</td>
                          <td className="p-4 pr-6 align-top">
                            <div className="flex flex-wrap gap-2 justify-center max-w-[250px] mx-auto">
                              {job.status === 'pending' && (
                                <>
                                  <button onClick={() => changeJobStatus(job, 'approved')} className="px-3 py-1.5 bg-blue-500 text-white font-bold rounded-lg text-xs hover:bg-blue-600 shadow-sm">批准 (扣Quota)</button>
                                  <button onClick={() => changeJobStatus(job, 'rejected')} className="px-3 py-1.5 bg-red-50 text-red-600 font-bold rounded-lg text-xs hover:bg-red-100 border border-red-100">退回</button>
                                </>
                              )}
                              {job.status === 'approved' && <button onClick={() => changeJobStatus(job, 'printing')} className="px-3 py-1.5 bg-purple-500 text-white font-bold rounded-lg text-xs hover:bg-purple-600 shadow-sm">開始打印</button>}
                              {job.status === 'printing' && (
                                <>
                                  <button onClick={() => changeJobStatus(job, 'ready')} className="px-3 py-1.5 bg-emerald-500 text-white font-bold rounded-lg text-xs hover:bg-emerald-600 shadow-sm">完成,待領</button>
                                  <button onClick={() => changeJobStatus(job, 'failed')} className="px-3 py-1.5 bg-orange-500 text-white font-bold rounded-lg text-xs hover:bg-orange-600 shadow-sm">炒車(不退)</button>
                                </>
                              )}
                              {job.status === 'ready' && <button onClick={() => changeJobStatus(job, 'completed')} className="px-3 py-1.5 bg-stone-800 text-white font-bold rounded-lg text-xs hover:bg-stone-900 shadow-sm">已取走</button>}
                              {['completed', 'rejected', 'failed'].includes(job.status) && <span className="text-stone-400 text-xs font-medium bg-stone-100 px-3 py-1 rounded-full border border-stone-200">已結案</span>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* --- 職員專用：管理學員名單 Modal --- */}
          {showStudentModal && (
            <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-3xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
                <div className="p-5 sm:p-6 border-b border-stone-100 flex justify-between items-center bg-stone-50">
                  <h3 className="text-xl font-bold text-stone-800 flex items-center gap-2"><Users className="text-amber-500" /> 學員名單管理</h3>
                  <div className="flex items-center gap-2">
                    <button onClick={handleExportStudentsCSV} className="flex items-center gap-1.5 bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-emerald-700 transition shadow-sm">
                      <Download size={14} /> 匯出 Excel 備份
                    </button>
                    <button onClick={() => setShowStudentModal(false)} className="text-stone-400 hover:text-stone-700 bg-white p-2 rounded-full shadow-sm border border-stone-100"><X size={20}/></button>
                  </div>
                </div>
                
                <div className="p-5 sm:p-6 flex-1 overflow-y-auto bg-[#FAFAF9]">
                  <div className="bg-white p-5 rounded-2xl border border-stone-200 mb-6 shadow-sm">
                    <div className="flex gap-6 mb-5 border-b border-stone-100">
                      <button onClick={() => setAddMode('single')} className={`pb-3 font-bold text-sm transition-colors relative ${addMode === 'single' ? 'text-amber-600' : 'text-stone-400 hover:text-stone-600'}`}>
                        <span className="flex items-center gap-1.5"><Plus size={16}/> 單筆新增</span>
                        {addMode === 'single' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 rounded-t-full"></div>}
                      </button>
                      <button onClick={() => setAddMode('batch')} className={`pb-3 font-bold text-sm transition-colors relative ${addMode === 'batch' ? 'text-amber-600' : 'text-stone-400 hover:text-stone-600'}`}>
                        <span className="flex items-center gap-1.5"><FileText size={16}/> 批量新增 (Excel)</span>
                        {addMode === 'batch' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 rounded-t-full"></div>}
                      </button>
                    </div>

                    {addMode === 'single' ? (
                      <form onSubmit={handleAddStudent} className="flex flex-col sm:flex-row gap-4 items-end animate-in fade-in">
                        <div className="flex-1 w-full">
                          <label className="block text-xs font-bold text-stone-500 mb-1">學員姓名</label>
                          <input type="text" required value={newStudentName} onChange={e => setNewStudentName(e.target.value)} className="w-full border-2 border-stone-200 rounded-xl py-2 px-3 outline-none focus:border-amber-500" placeholder="例如: 李小明"/>
                        </div>
                        <div className="flex-1 w-full">
                          <label className="block text-xs font-bold text-stone-500 mb-1">登入用電話號碼</label>
                          <input type="tel" required value={newStudentPhone} onChange={e => setNewStudentPhone(e.target.value)} className="w-full border-2 border-stone-200 rounded-xl py-2 px-3 outline-none focus:border-amber-500" placeholder="例如: 61234567"/>
                        </div>
                        <button type="submit" className="w-full sm:w-auto bg-stone-800 text-white font-bold py-2.5 px-6 rounded-xl hover:bg-stone-700 shadow-sm flex-shrink-0">新增並派發 20 Quota</button>
                      </form>
                    ) : (
                      <form onSubmit={handleBatchAddStudent} className="flex flex-col gap-3 animate-in fade-in">
                        <label className="block text-xs font-bold text-stone-500 mb-1">請貼上 Excel 內容 <span className="font-normal">(格式：學員姓名 [逗號/Tab] 電話號碼)</span></label>
                        <textarea value={batchInput} onChange={e => setBatchInput(e.target.value)} placeholder="陳大文, 98765432&#10;李小明, 61234567" className="w-full border-2 border-stone-200 rounded-xl py-3 px-4 outline-none focus:border-amber-500 min-h-[120px] font-mono text-sm leading-relaxed whitespace-pre" required />
                        <button type="submit" className="w-full sm:w-auto self-end bg-stone-800 text-white font-bold py-2.5 px-6 rounded-xl hover:bg-stone-700 shadow-sm mt-1">批量新增並派發 20 Quota</button>
                      </form>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-stone-50 text-stone-500 border-b border-stone-100">
                            <th className="p-3 pl-5 font-bold whitespace-nowrap">學員姓名</th>
                            <th className="p-3 font-bold whitespace-nowrap">電話 (登入ID)</th>
                            <th className="p-3 font-bold whitespace-nowrap">剩餘 Quota</th>
                            <th className="p-3 font-bold whitespace-nowrap">到期日</th>
                            <th className="p-3 pr-5 font-bold whitespace-nowrap text-right">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {students.map(student => (
                            <tr key={student.id} className="border-b border-stone-50 hover:bg-stone-50/50 transition">
                              <td className="p-3 pl-5 font-bold text-stone-800 whitespace-nowrap">{student.name}</td>
                              <td className="p-3 font-mono text-stone-600 whitespace-nowrap">{student.phone}</td>
                              <td className="p-3 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <button onClick={() => handleAdjustQuota(student, -1)} className="w-6 h-6 flex items-center justify-center bg-stone-100 text-stone-500 hover:bg-stone-200 hover:text-stone-800 rounded-full transition" title="減少一次"><Minus size={12}/></button>
                                  <span className="bg-amber-100 text-amber-800 px-2 py-1 rounded-md font-bold min-w-[3rem] text-center">{student.quota} 次</span>
                                  <button onClick={() => handleAdjustQuota(student, 1)} className="w-6 h-6 flex items-center justify-center bg-stone-100 text-stone-500 hover:bg-stone-200 hover:text-stone-800 rounded-full transition" title="增加一次"><Plus size={12}/></button>
                                </div>
                              </td>
                              <td className="p-3 text-stone-500 whitespace-nowrap">{student.expiry}</td>
                              <td className="p-3 pr-5 whitespace-nowrap text-right">
                                {studentToDelete === student.id ? (
                                  <div className="flex flex-col items-end gap-1.5 animate-in slide-in-from-right fade-in">
                                    <span className="text-xs font-bold text-red-500">確定刪除？</span>
                                    <div className="flex gap-1.5">
                                      <button onClick={() => setStudentToDelete(null)} className="px-2 py-1 text-xs font-bold rounded-md bg-stone-100 text-stone-600 hover:bg-stone-200 transition">取消</button>
                                      <button onClick={() => confirmDeleteStudent(student.id)} className="px-2 py-1 text-xs font-bold rounded-md bg-red-500 text-white hover:bg-red-600 transition shadow-sm">刪除</button>
                                    </div>
                                  </div>
                                ) : (
                                  <button onClick={() => setStudentToDelete(student.id)} className="text-stone-400 hover:text-red-500 transition p-1.5 bg-stone-50 rounded-md border border-stone-200 hover:border-red-200 hover:bg-red-50" title="刪除學員"><Trash2 size={16}/></button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </>
      )}
    </div>
  );
}
