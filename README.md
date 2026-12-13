# Ôn Thi Trắc Nghiệm Cá Nhân Hóa

Ứng dụng web ôn thi trắc nghiệm 100% static (React + Vite + TypeScript + Tailwind CSS), tối ưu cho cả máy tính và điện thoại, lưu tiến trình tự động vào `localStorage` và triển khai miễn phí trên GitHub Pages.

## Tính năng chính
- **3 cấp điều hướng trực quan:** Môn học → Chương / Phần → Bộ đề → Màn hình làm bài, có Breadcrumb quay lại nhanh.
- **Tách rời dữ liệu 100% qua JSON (`public/data/`):** Chỉ cần thêm file `.json` mới và khai báo trong `public/data/catalog.json`, web tự động cập nhật.
- **Màn hình làm bài thông minh:**
  - Tự động chuyển câu với tốc độ `1.2s` / `1.8s` / `2.5s`, có thanh đếm ngược và nút **Tạm dừng** (`Space`).
  - Giải thích chi tiết ngay sau khi chọn đáp án.
  - 2 nhãn cá nhân: **⭐ Câu hay nên ôn** (`S`) và **🔥 Câu khó** (`H`).
  - Bộ lọc thông minh: `Tất cả`, `⭐ Câu hay`, `🔥 Câu khó`, `❌ Làm sai`, `📝 Chưa làm`, kết hợp lọc theo **Chuyên đề**.
  - **Sơ đồ câu hỏi (Question Map)** nhảy nhanh tới từng câu, Xáo trộn câu hỏi, Làm lại mục đang lọc, Dark Mode, Phím tắt (`A-D` / `1-4`, `←` `→`, `S`, `H`, `Space`).
- **Sao lưu / Khôi phục (Backup & Restore):** Xuất/nhập toàn bộ tiến trình tất cả các môn qua 1 file `.json`.

## Cách thêm môn học / đề mới
1. Tạo file JSON câu hỏi trong `public/data/<ten-mon>/<ten-de>.json` theo định dạng:
   ```json
   [
     {
       "id": 1,
       "topic": "Tên chuyên đề",
       "question": "Nội dung câu hỏi?",
       "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
       "answer": 0,
       "explanation": "Giải thích ngắn gọn."
     }
   ]
   ```
2. Khai báo đường dẫn file vào `public/data/catalog.json`.
3. `git push` lên nhánh `main` — GitHub Actions sẽ tự động build và deploy lên GitHub Pages.
