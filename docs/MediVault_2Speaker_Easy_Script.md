# Team Nova - MediVault 2-Speaker Easy Stage Script (Akash & Manish)
**Event:** Google Elite Hackathon 2026 - Scope Global Skills University (SGSU), Bhopal (11 Dec 2026)  
**Team:** Team Nova | **College:** Dr C.V. Raman University, Vaishali, Bihar  
**Speakers:** Akash Kumar (Team Captain) & Manish Kumar Mahto  
**Live Website:** https://dev-akash16.github.io/Medi-Vault/  
**Live Cloud Run API:** https://medivault-platform-298898743699.asia-south1.run.app  

---

## Stage Rules (Bolne Ka Tarika)
1. **Screen dekh kar mat padhein:** Sirf slide change karein, aur **Judges ki aankhon mein dekh kar** muskura ke bolein.
2. **Ek saans mein tezi se na bolein:** Har line ke baad 1 second rukhein taaki baat clear samajh aaye.
3. **Interactive Hook:** Jury se chhota sa sawal pooch kar start karein (jaise *"Sir, kya kabhi doctor ke paas jaate waqt purani report ghar par chhoot gayi hai?"*) — isse judges turant connect karte hain.
4. **Live Tab Ready Rakhein:** Pitch shuru hone se pehle laptop par `https://dev-akash16.github.io/Medi-Vault/` open rakhein.

---

## Speaker Split (5 to 7 Minutes Total)
- **Akash Kumar (Captain - Problem, Demo & Live Portals):** Slides **1, 2, 3, 5, 6, 7, 15**
- **Manish Kumar Mahto (Tech, Google Cloud, AI & Security):** Slides **4, 8, 9, 10, 11, 12, 13, 14**

---

## Step-by-Step Slide Script (Easy Words Only)

### SLIDE 1 - Title & Introduction | Speaker: AKASH KUMAR (25 sec)
> "Good morning respected Jury and Organising Team! Mera naam **Akash Kumar** hai, aur main **Team Nova** ka Captain hoon, **Dr C.V. Raman University, Vaishali, Bihar** se. Mere saath hain mere teammate **Manish Kumar Mahto**. Aaj hum apna working platform **MediVault** present kar rahe hain, jiska simple mission hai: **One Patient, One Lifetime Medical History, Multiple Approved Doctors**."

### SLIDE 2 - Problem & Solution | Speaker: AKASH KUMAR (30 sec)
> "Sir, aapne dekha hoga ki aaj kal patient ki saari reports aur purani dawaiyon ka parcha alag-alag jagah bikhra rehta hai. Jab bhi hum naye doctor ke paas jaate hain, toh purani bimari, allergy aur pichhle tests phir se shuru se batane padte hain - aur emergency mein agar parcha kho jaye toh bada risk hota hai. **MediVault** is problem ko solve karta hai. Yahan har patient ko ek unique ID milti hai (`MV-PAT-2026-...`) aur har doctor ko unki unique ID (`MV-DOC-2026-...`), taaki poora health record ek hi secure jagah par hamesha safe rahe."

### SLIDE 3 - Live Website & Login Portals | Speaker: AKASH KUMAR (20 sec)
> "Yeh hamari live chal rahi website hai jo abhi internet par deployed hai. Ismein **3 alag-alag login portals** hain: **Patient** ke liye, **Doctor** ke liye aur **Admin** ke liye. Ab iske peeche ka technical setup aur Google Cloud architecture batane ke liye main **Manish** ko bulana chahunga."

### SLIDE 4 - Tech Stack & Cloud Setup | Speaker: MANISH KUMAR MAHTO (35 sec)
> "Thank you Akash. Good morning Judges! Humne **MediVault** ko fast aur real-world use ke hisaab se banaya hai. Hamara frontend **React aur Vite** par bana hai jo **GitHub Pages** par live hai, aur hamara backend **Node.js aur Express** par hai jo **Google Cloud Run** (`asia-south1`, Mumbai region) par live chal raha hai. Saath hi ismein **MongoDB**, **Google Cloud Storage**, aur **Google Gemini AI** directly jude hue hain. Ab aage ka live Patient aur Doctor experience Akash dikhayenge."

### SLIDE 5 - Patient Dashboard & Health Report PDF | Speaker: AKASH KUMAR (35 sec)
> "Thank you Manish. Patient login karne ke baad ek clean dashboard par apni poori lifetime health history dekh sakta hai - jaise abhi kaun si bimari chal rahi hai, kaun si allergy hai, BP aur heart rate ke charts, lab reports, vaccine aur surgery ka poora timeline. Sabse acchi baat: ek click mein patient apni **Poori Health Report PDF** download kar sakta hai aur kisi bhi naye doctor ko dikha sakta hai."

### SLIDE 6 - Medicine Tracker & Safety Lock | Speaker: AKASH KUMAR (25 sec)
> "Is screen par patient apni saari chal rahi aur purani dawaiyon ki list, dose aur timing dekh sakta hai. Aur ek zaroori rule: patient doctor ki likhi hui dawai ya diagnosis ko khud change nahi kar sakta, taaki har medical record bilkul asli aur pakka bana rahe."

### SLIDE 7 - Doctor Portal & Patient Permission | Speaker: AKASH KUMAR (35 sec)
> "Ab baat karte hain **Doctor Portal** ki. Doctor Patient ID daal kar patient ko search kar sakta hai, lekin **patient ki permission ke bina ek bhi record nahi khulega**. Jaise hi patient app se **Allow** karta hai, doctor ko patient ki allergy warning, purani bimari aur dawaiyan dikh jaati hain. Phir doctor naya checkup aur prescription add karta hai - aur woh record hamesha ke liye save ho jata hai. Ismein Google AI kaise madad karta hai, yeh Manish batayenge."

### SLIDE 8 - Google Gemini AI (Drug Safety & Hinglish Assistant) | Speaker: MANISH KUMAR MAHTO (35 sec)
> "Thanks Akash. Humne **Google Gemini 2.5 Flash AI** ko do real kaam mein lagaya hai. Pehla, jab doctor prescription likhta hai, toh AI turant check karta hai ki kahin koi dawai patient ki allergy ya purani dawai se react toh nahi karegi. Doosra, Patient Portal mein hamara **Smart Health Assistant** hai jo patient ke **Hindi (Hinglish) aur English** dono sawalon ka seedha jawab deta hai - bina doctor ki jagah liye."

### SLIDE 9 - Admin Control Center & Live Cloud Status | Speaker: MANISH KUMAR MAHTO (25 sec)
> "Admin Panel mein hum poore system ka live status dekh sakte hain - kitne patients hain, kaun se naye doctors verify hue hain ya pending hain, aur Google Cloud ki kaun-kaun si services live chal rahi hain. Privacy ke liye Admin bhi bina reason ke kisi patient ka private data nahi padh sakta."

### SLIDE 10 - Google Cloud Platform Integration | Speaker: MANISH KUMAR MAHTO (35 sec)
> "Sir, Google Cloud is project ka sabse strong hissa hai. Hamare project **`medi-vault-2026`** mein 3 live Google Cloud services kaam kar rahi hain:
> 1. **Google Cloud Run (`asia-south1`):** Jahan hamara poora backend server live run ho raha hai.
> 2. **Google Cloud Storage:** Bucket `medi-vault-2026-records` mein medical records aur system backup auto-save hota hai.
> 3. **Google Gemini 2.5 Flash API:** Jo doctor safety check aur patient AI chat chalata hai."

### SLIDE 11 - Privacy & Strong Security | Speaker: MANISH KUMAR MAHTO (25 sec)
> "Security sirf dikhane ke liye nahi, balki backend par pakki lagayi gayi hai. Password encrypted rehta hai, login tokens secure hain, aur ek patient kisi doosre patient ka record kabhi nahi khol sakta. Har baar jab koi doctor kisi patient ka record dekhta hai, toh uska **pakka record (Audit Log)** date aur time ke saath save hota hai."

### SLIDE 12 - Database Setup (17 Clean Models) | Speaker: MANISH KUMAR MAHTO (20 sec)
> "Saara data ek badi file mein rakhne ki jagah humne **17 alag-alag saaf database tables** (User, Patient, Doctor, Checkup, Prescription, Permission, Audit Log) mein baanta hai, taaki hazaron patients hone par bhi website super fast chale."

### SLIDE 13 - Judging Points Match | Speaker: MANISH KUMAR MAHTO (20 sec)
> "Is slide mein aap dekh sakte hain ki Hackathon ke saare judging points - jaise **100% Working Features, Clean Design, Google Cloud Live Setup aur AI Safety** - humne real website par poori tarah implement kiye hain."

### SLIDE 14 - Aage Ka Plan (Future Growth) | Speaker: MANISH KUMAR MAHTO (20 sec)
> "Aage chal kar hum ismein Bharat Sarkar ki **ABHA / Digital Health ID**, smartwatch ke BP/heart-rate data aur **Emergency QR Card** ko jodenge taaki ambulance mein bhi doctor turant allergy aur blood group dekh sake. Ab final Live Demo QR ke liye main Akash ko invite karta hoon."

### SLIDE 15 - Live QR Code & Thank You | Speaker: AKASH KUMAR (25 sec)
> "Thank you Manish! Judges, aap abhi apne phone ka camera khol kar screen par dikh raha **QR Code** scan kar sakte hain aur seedha hamari live website **`dev-akash16.github.io/Medi-Vault/`** chala kar dekh sakte hain. Demo login (`patient@medivault.io` / `Patient@123`) screen par diya hai. Thank you so much for your time - ab hum aapke sawalon aur live demo ke liye taiyar hain!"

---

## Top 5 Jury Questions & Simple Answers

1. **Q: Kya doctor bina patient ke pooche uska record dekh sakta hai?**
   - **Ans:** *"Nahi sir. Jab tak patient apne account se doctor ko Allow nahi karega, backend server koi bhi medical data nahi bhejega. Patient jab chahe access band bhi kar sakta hai."*
2. **Q: Agar patient khud apni report ya purani prescription badalne ki koshish kare toh?**
   - **Ans:** *"Woh allowed nahi hai sir. Doctor ka banaya hua checkup aur prescription locked rehta hai, taaki purana record bilkul sahi aur asli rahe."*
3. **Q: Aapne Google Cloud ki kaun si services live use ki hain?**
   - **Ans:** *"Project `medi-vault-2026` mein hamara backend **Google Cloud Run** par live hai, data backup **Google Cloud Storage** (`medi-vault-2026-records`) mein save hota hai, aur AI feature **Google Gemini 2.5 Flash** par chal raha hai."*
4. **Q: Agar AI ka server ya internet kabhi slow ho jaye toh website band hogi?**
   - **Ans:** *"Nahi sir, humne AI ke saath ek smart backup mode bhi rakha hai taaki patient ko basic guidance milti rahe aur checkup/prescription wala kaam kabhi na ruke."*
5. **Q: Ismein naye hospitals ya hazaron patients kaise handle honge?**
   - **Ans:** *"Hamara backend Cloud Run par hai jo traffic badhne par khud scale hota hai, aur database 17 alag hisson mein bana hai isliye data kitna bhi badhe, speed fast rahegi."*
