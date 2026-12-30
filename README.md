# QnAudio

Trình phát nhạc/video để dạy và luyện nghe: lặp đoạn A-B, phát chậm mà giọng vẫn tự nhiên, chữ đọc
được từ cuối lớp.

Có **2 cách dùng**, tính năng như nhau vì cả hai chạy cùng một file [QnAudio.html](QnAudio.html):

| | Hợp với |
|---|---|
| **App macOS** (`.dmg`, chưa tới 1 MB) | Máy Mac, muốn double-click file nhạc là mở, hoặc gửi cho người khác |
| **File `QnAudio.html`** | Máy bất kỳ có Safari hoặc Chrome, kể cả Windows, không cài gì |

## Cách 1: app macOS

Chạy trên Mac chip Apple và Mac Intel, macOS 12 trở lên. App không có chữ ký trả phí của Apple, nên
**lần mở đầu tiên** macOS sẽ chặn và cần cho phép bằng tay:

1. Tải file `.dmg` ở [bản mới nhất](https://github.com/ThienAn1307/QnAudio/releases/latest), mở ra, kéo **QnAudio** vào thư mục **Applications**.
2. Mở QnAudio. macOS báo không xác minh được app → nhấn **Done** (đừng nhấn *Move to Trash*).
3. Vào **System Settings → Privacy & Security**, kéo xuống mục Security, nhấn **Open Anyway**
   cạnh dòng nhắc tới QnAudio, rồi nhập mật khẩu máy.
4. Từ lần sau mở như app bình thường.

Trên macOS 14 trở về trước có thể làm nhanh hơn: chuột phải vào app → **Open** → **Open**.

Từng dùng bản tên cũ là **AikPlayer** thì cài QnAudio xong hãy kéo AikPlayer vào Thùng rác.

Muốn mở nhạc bằng app: chuột phải vào file hoặc thư mục trong Finder → **Open With → QnAudio**.

### Cập nhật

Mỗi lần mở, app hỏi GitHub xem có bản mới không. Có thì hiện một dòng dưới thanh tiêu đề; bấm **Cập nhật**
là xong, không phải cài lại. Đang mở bài thì nhạc không bị ngắt: bản mới dùng từ lần mở app sau, hoặc
bấm **Dùng ngay**. Kiểm tra bằng tay ở **Cài đặt → Kiểm tra cập nhật**. Bản mới bị lỗi thì app tự quay
về bản trước.

Cách này chỉ thay trang `QnAudio.html`. Khi chính vỏ app (`macos/*.swift`) có thay đổi mà trang cần đến,
nút sẽ là **Tải bản mới** và phải cài lại từ `.dmg`.

### Phát hành bản mới (cho người viết app)

1. Tăng `CFBundleShortVersionString` và `CFBundleVersion` trong [macos/Info.plist](macos/Info.plist). Trang
   cần tính năng mới của vỏ app thì đặt `QnMinShell` bằng phiên bản đó.
2. Merge vào nhánh `mac-build`. Mọi test đạt thì workflow **Build macOS** tự đăng `.dmg`, `QnAudio.html` và
   `latest.json` lên Releases, rồi cho một app đời trước cập nhật thật để kiểm tra.

Đẩy lên nhánh khác thì chỉ build và test; file `.dmg` nằm trong mục **QnAudio-mac** của lần chạy đó ở tab
**Actions**. Có máy Mac thì chạy `macos/build.sh`, kết quả nằm trong `dist/`.

## Cách 2: mở file `QnAudio.html`

Chép duy nhất file này sang máy cần dùng (AirDrop, USB, Google Drive…) rồi double-click. Safari hỏi
“Upload” khi chọn thư mục thì cứ chọn **Upload**: file không được gửi đi đâu, mọi thứ chạy trong máy.
Chrome không cho trang mở kiểu này đọc thư mục kéo thả; khi đó hãy dùng nút **Mở thư mục**.

## Cách dùng

1. Nhấn **Mở thư mục** (góc trên bên phải), hoặc kéo thả file vào cửa sổ. Mở nhiều bài thì bài đầu được
   nạp sẵn và **chờ bạn bấm ▶**; mở đúng một file thì phát luôn.
2. **Double-click** một bài trong Playlist để phát. Nút ✕ (hoặc phím `Delete`) bỏ bài khỏi danh sách.
3. Nối thêm file: nhấn **Thêm** trên Playlist, hoặc thả file vào Playlist. Thả chỗ khác là mở danh sách
   mới; lỡ tay thì nhấn **Hoàn tác** trong 8 giây.
4. Nút ở góc trên chọn việc khi hết bài: **Hết bài thì dừng** (mặc định), **Phát cả danh sách** (file
   hỏng được báo rồi bỏ qua), hoặc **Lặp bài này**.

## Phím tắt

| Phím | Chức năng |
|---|---|
| `Space` | Phát / Tạm dừng |
| `←` / `→` | Tua 5 giây |
| `Cmd` + `←` / `→` | Tua 30 giây |
| `Shift` + `←` / `→` | Tua 1 phút |
| `↑` / `↓` | Âm lượng ±5% |
| `[` | Đặt **điểm A** (đầu đoạn lặp) |
| `]` | Đặt **điểm B** (cuối đoạn lặp) |
| `\` | Hủy lặp A-B |
| `F` hoặc `Enter` | Toàn màn hình (`Esc` để thoát) |
| `M` | Tắt tiếng |
| `O` / `D` | Mở file / Mở thư mục |
| `L` / `P` | Ẩn hiện Playlist / Cài đặt |
| `B` / `N` (hoặc `PageUp` / `PageDown`) | Bài trước / Bài sau |
| `C` / `X` | Tăng / Giảm tốc độ **0.1×** mỗi lần |
| `Z` | Đặt lại tốc độ về 1.0× |
| `V` | Bật/tắt **Giữ cao độ** (xem mục dưới) |

## Phát chậm: giữ nguyên cao độ mà tiếng vẫn sạch

Tốc độ phát chỉnh theo bước **0.1×**, trong khoảng **0.5× – 2.0×**. Tốc độ hiện tại luôn
hiển thị giữa hai nút **−** và **+**; bấm vào đó để về ngay 1.0×.

Với file nhạc, ứng dụng không dùng bộ co giãn có sẵn của trình duyệt mà tự phân tích phổ và giãn từng
họa âm của giọng, nên tiếng không bị rè. Riêng phụ âm bật (t, k, p…) được chép đúng tốc độ gốc để nghe
rõ; phần giãn dồn vào nguyên âm và khoảng lặng.

Đo trên giọng tổng hợp, so với bản chậm chuẩn tính được chính xác (tiếng lọt vào giữa các họa âm, càng
thấp càng sạch):

| Tốc độ | Hiện tại | Bản trước (WSOLA) |
|---|---|---|
| 0.7× | **0,1 dB** | 5,1 dB |
| 0.5× | **1,4 dB** | 12,9 dB |

Đây là số đo trên giọng tổng hợp; với bài thật hãy tin tai mình. Phụ âm bật ở cả hai tốc độ vẫn sắc bằng
bản gốc. Khi lặp A-B, file nhạc dừng đúng tại B và nhỏ dần trong 6 ms cuối để không có tiếng "tách";
video thì có thể lọt thêm một đoạn rất ngắn sau B. Ở đúng 1.0× dữ liệu được chép thẳng, không biến đổi.

Nhờ đó bạn cứ để **Giữ cao độ BẬT** ở mọi tốc độ: giọng đọc vẫn đúng cao độ gốc.

Nút **“Giữ cao độ”** (bảng Cài đặt, hoặc phím `V`) khi **TẮT** sẽ chuyển sang
đổi tần số lấy mẫu — giọng trầm/cao theo tốc độ như băng cassette. Lựa chọn được ghi nhớ
cho lần mở sau. Đổi bài không làm mất tốc độ đang chọn.

Dòng **Âm thanh** trong bảng Cài đặt cho biết đang dùng bộ nào:

- **Chất lượng cao**: file nhạc, thuật toán tự cài.
- **Bộ giải mã hệ thống**: file video, nhạc dài hơn 30 phút (để không chiếm hết bộ nhớ; trừ WMA), hoặc định dạng
  app không tự giải mã được. Khi đó phát chậm có thể hơi rè; tắt “Giữ cao độ” là hết.

## Lặp đoạn A-B

1. Nhấn **A** ở đầu đoạn: cờ **A** cắm lên thanh tua.
2. Nhấn **B** ở cuối đoạn: cả đoạn được tô vàng, và dòng **LẶP … → …** nhấp nháy cạnh đồng hồ lớn.
3. Nhấn **Hủy lặp** để thôi. Đặt B trước A, hoặc đoạn ngắn hơn 0,2 giây, thì app báo rõ thay vì im lặng.

## Định dạng hỗ trợ

Dùng bộ giải mã của Safari (app macOS cũng vậy) hoặc của trình duyệt bạn mở: MP3, M4A, AAC, WAV, FLAC,
MP4, MOV, M4V. AIFF và CAF cần Safari hoặc app macOS. OGG và WebM tùy phiên bản macOS; Chrome thì phát được.

**WMA** (v1/v2) do app tự giải mã, vì Safari và Chrome đều không đọc được. App nhận diện theo nội dung
file, nên file WMA bị đổi đuôi thành `.mp3` vẫn phát bình thường. WMA Pro, Lossless, Voice và file có
khóa bản quyền (DRM), hoặc dài hơn 60 phút, thì chưa hỗ trợ; app sẽ báo rõ lý do. Bộ giải mã viết lại theo FFmpeg (LGPL 2.1+).

File MKV/HEVC có thể không phát được — đó là giới hạn của trình duyệt, không phải lỗi ứng dụng.

## Riêng tư

Bài nghe chỉ nằm trong máy bạn: không gửi file đi đâu, không thu thập dữ liệu. App macOS chỉ kết nối tới
GitHub để hỏi và tải bản mới; file `QnAudio.html` mở bằng trình duyệt thì không kết nối mạng. Chỉ có mức âm lượng, chế độ hết bài và lựa chọn “Giữ cao độ” được lưu lại trên máy.

## Chạy test

`node tests/run-chrome.mjs` (cần Chrome và Node.js 22 trở lên), và `tests/webkit/run.sh` trên máy Mac.

Vỏ Electron cũ (`main.js`, `preload.js`, `package.json`) vẫn còn trong repo nhưng app macOS không dùng tới.

## Giấy phép

Mã nguồn mở theo [LGPL 2.1](LICENSE) hoặc mới hơn, vì bộ giải mã WMA viết lại từ FFmpeg vốn theo giấy phép này.
