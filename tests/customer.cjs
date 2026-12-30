const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5100/';
const TIMEOUT = 8000;

function logResult(name, ok, detail = '') {
  console.log('TEST ' + JSON.stringify({ name, ok, detail }));
}

async function runTests() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  page.on('dialog', async (dialog) => {
    await dialog.accept();
  });

  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (/4\d\d/.test(text) || text.includes('Unauthorized') || text.includes('Failed to load resource')) {
        return;
      }
      consoleErrors.push(text);
    }
  });

  page.on('pageerror', (err) => {
    consoleErrors.push(err.message);
  });

  const timestamp = Date.now();
  const user1 = {
    name: 'Müşteri Bir',
    email: `testuser1_${timestamp}@test.local`,
    password: `pass_${timestamp}`
  };
  const user2 = {
    name: 'Müşteri İki',
    email: `testuser2_${timestamp}@test.local`,
    password: `pass_${timestamp}`
  };

  // 1. Kayıt olma
  try {
    await page.goto(BASE_URL);
    await page.waitForLoadState('networkidle');

    const regToggle = page.locator('button:has-text("Hesabım yok, kayıt ol")');
    if (await regToggle.isVisible({ timeout: 2000 })) {
      await regToggle.click();
    }

    await page.fill('input[name="name"]', user1.name);
    await page.fill('input[name="email"]', user1.email);
    await page.fill('input[name="password"]', user1.password);

    await page.click('button:has-text("Kayıt ol")');

    await page.waitForSelector('text=Randevu Defteri', { timeout: TIMEOUT });
    await page.waitForSelector('button:has-text("Çıkış")', { timeout: TIMEOUT });

    logResult('Kullanıcı kaydı', true, '');
  } catch (err) {
    logResult('Kullanıcı kaydı', false, err.message);
  }

  // 2. Çıkış yapma
  try {
    await page.click('button:has-text("Çıkış")');
    await page.waitForSelector('button:has-text("Giriş yap")', { timeout: TIMEOUT });
    logResult('Çıkış yapma', true, '');
  } catch (err) {
    logResult('Çıkış yapma', false, err.message);
  }

  // 3. Hatalı giriş
  try {
    const regToggle = page.locator('button:has-text("Hesabım yok, kayıt ol")');
    if (!await regToggle.isVisible({ timeout: 1000 })) {
      const loginToggle = page.locator('button:has-text("Zaten hesabım var, giriş yap")');
      if (await loginToggle.isVisible({ timeout: 1000 })) {
        await loginToggle.click();
      }
    }

    await page.fill('input[name="email"]', user1.email);
    await page.fill('input[name="password"]', 'yanlissifre123');
    await page.click('button:has-text("Giriş yap")');

    await page.waitForSelector('[role="alert"]', { timeout: TIMEOUT });
    const alertText = await page.locator('[role="alert"]').textContent();
    if (alertText.length > 0) {
      logResult('Hatalı giriş', true, '');
    } else {
      logResult('Hatalı giriş', false, 'Hata mesajı görünmedi');
    }
  } catch (err) {
    logResult('Hatalı giriş', false, err.message);
  }

  // 4. Giriş yapma
  try {
    await page.fill('input[name="email"]', user1.email);
    await page.fill('input[name="password"]', user1.password);
    await page.click('button:has-text("Giriş yap")');

    await page.waitForSelector('button:has-text("Çıkış")', { timeout: TIMEOUT });
    logResult('Giriş yapma', true, '');
  } catch (err) {
    logResult('Giriş yapma', false, err.message);
  }

  // 5. Hatalı ve boş form
  try {
    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector('button:has-text("Yeni müşteri")', { timeout: TIMEOUT });

    await page.click('button:has-text("Yeni müşteri")');
    await page.waitForSelector('form', { timeout: TIMEOUT });

    await page.locator('form button:has-text("Müşteri ekle")').click();

    const isModalStillVisible = await page.isVisible('form');
    if (!isModalStillVisible) {
      throw new Error('Boş form gönderiminde modal kapandı');
    }

    await page.click('button:has-text("Vazgeç")');
    logResult('Hatalı ve boş form', true, '');
  } catch (err) {
    logResult('Hatalı ve boş form', false, err.message);
  }

  // 6. Projenin ana işini baştan sona yapma (Müşteri ve Randevu ekle, düzenle, sil)
  try {
    const custName = `Müşteri Test ${timestamp}`;
    const custPhone = '05550000000';
    const updatedPhone = '05559999999';

    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector('button:has-text("Yeni müşteri")', { timeout: TIMEOUT });
    await page.click('button:has-text("Yeni müşteri")');
    await page.fill('input[name="name"]', custName);
    await page.fill('input[name="phone"]', custPhone);
    await page.locator('form button:has-text("Müşteri ekle")').click();

    await page.waitForSelector(`text=${custName}`, { timeout: TIMEOUT });

    // Edit Customer
    const custCard = page.locator('article, div', { hasText: custName }).filter({ has: page.locator('button:has-text("Düzenle")') }).first();
    await custCard.locator('button:has-text("Düzenle")').click();
    await page.waitForSelector('input[name="phone"]', { timeout: TIMEOUT });
    await page.fill('input[name="phone"]', updatedPhone);
    await page.locator('form button:has-text("Kaydet")').click();
    await page.waitForSelector(`text=${updatedPhone}`, { timeout: TIMEOUT });

    // Add Appointment
    await page.click('button:has-text("Randevular")');
    await page.waitForSelector('button:has-text("Yeni randevu")', { timeout: TIMEOUT });
    await page.click('button:has-text("Yeni randevu")');

    // Wait for customer to be selectable (either option or loaded)
    await page.waitForSelector('select[name="customer_id"]', { timeout: TIMEOUT });
    await page.waitForTimeout(500);

    const optionValue = await page.evaluate((name) => {
      const opt = Array.from(document.querySelectorAll('select[name="customer_id"] option')).find(o => o.textContent.includes(name));
      return opt ? opt.value : null;
    }, custName);

    if (!optionValue) {
      throw new Error('Müşteri randevu formunda seçilemedi');
    }

    await page.selectOption('select[name="customer_id"]', optionValue);

    await page.fill('input[name="service"]', 'Detaylı Temizlik');
    await page.fill('input[name="appt_time"]', '15:30');
    await page.fill('textarea[name="note"]', 'Özel istekler var');
    await page.locator('form button:has-text("Randevu oluştur")').click();

    await page.waitForSelector('text=Detaylı Temizlik', { timeout: TIMEOUT });

    // Edit Appointment / Change Status
    const apptCard = page.locator('article, div', { hasText: 'Detaylı Temizlik' }).first();
    const completeBtn = apptCard.locator('button:has-text("Tamamla")');
    if (await completeBtn.isVisible({ timeout: 2000 })) {
      await completeBtn.click();
      await page.waitForSelector('article, div', { hasText: 'Tamamlandı' }, { timeout: TIMEOUT });
    }

    // Edit appointment note
    await apptCard.locator('button:has-text("Düzenle")').click();
    await page.fill('textarea[name="note"]', 'Güncellenmiş not');
    await page.locator('form button:has-text("Kaydet")').click();
    await page.waitForSelector('text=Güncellenmiş not', { timeout: TIMEOUT });

    // Delete Appointment
    const apptToDelete = page.locator('article, div', { hasText: 'Detaylı Temizlik' }).first();
    await apptToDelete.locator('button:has-text("Sil")').click();
    await page.waitForSelector('text=Detaylı Temizlik', { state: 'detached', timeout: TIMEOUT });

    // Delete Customer
    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector(`text=${custName}`, { timeout: TIMEOUT });
    const custToDelete = page.locator('article, div', { hasText: custName }).filter({ has: page.locator('button:has-text("Sil")') }).first();
    await custToDelete.locator('button:has-text("Sil")').click();
    await page.waitForSelector(`text=${custName}`, { state: 'detached', timeout: TIMEOUT });

    logResult('Ana iş akışı (ekle, düzenle, sil)', true, '');
  } catch (err) {
    logResult('Ana iş akışı (ekle, düzenle, sil)', false, err.message);
  }

  // 7. Sayfa yenileyince verinin kalması
  try {
    const persistCustName = `Kalıcı Müşteri ${timestamp}`;
    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector('button:has-text("Yeni müşteri")', { timeout: TIMEOUT });
    await page.click('button:has-text("Yeni müşteri")');
    await page.fill('input[name="name"]', persistCustName);
    await page.locator('form button:has-text("Müşteri ekle")').click();

    await page.waitForSelector(`text=${persistCustName}`, { timeout: TIMEOUT });

    await page.reload();
    await page.waitForLoadState('networkidle');

    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector(`text=${persistCustName}`, { timeout: TIMEOUT });

    logResult('Sayfa yenileyince veri kalıcılığı', true, '');
  } catch (err) {
    logResult('Sayfa yenileyince veri kalıcılığı', false, err.message);
  }

  // 8. İkinci kullanıcının birincinin verisini görmemesi
  try {
    const privateCustName = `Gizli Müşteri User1 ${timestamp}`;
    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector('button:has-text("Yeni müşteri")', { timeout: TIMEOUT });
    await page.click('button:has-text("Yeni müşteri")');
    await page.fill('input[name="name"]', privateCustName);
    await page.locator('form button:has-text("Müşteri ekle")').click();
    await page.waitForSelector(`text=${privateCustName}`, { timeout: TIMEOUT });

    await page.click('button:has-text("Çıkış")');
    await page.waitForSelector('button:has-text("Giriş yap"), button:has-text("Kayıt ol")', { timeout: TIMEOUT });

    const regToggle = page.locator('button:has-text("Hesabım yok, kayıt ol")');
    if (await regToggle.isVisible({ timeout: 2000 })) {
      await regToggle.click();
    }
    await page.fill('input[name="name"]', user2.name);
    await page.fill('input[name="email"]', user2.email);
    await page.fill('input[name="password"]', user2.password);
    await page.click('button:has-text("Kayıt ol")');

    await page.waitForSelector('button:has-text("Çıkış")', { timeout: TIMEOUT });

    await page.click('button:has-text("Müşteriler")');
    await page.waitForSelector('h1:has-text("Müşteriler")', { timeout: TIMEOUT });

    const isVisible = await page.isVisible(`text=${privateCustName}`);
    if (isVisible) {
      throw new Error('İkinci kullanıcı birinci kullanıcının müşterisini gördü');
    }

    logResult('Kullanıcılar arası veri izolasyonu', true, '');
  } catch (err) {
    logResult('Kullanıcılar arası veri izolasyonu', false, err.message);
  }

  // 9. 390 px telefonda yatay taşma olmaması
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE_URL);
    await page.waitForLoadState('networkidle');

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });

    if (overflow) {
      throw new Error('390px ekran genişliğinde yatay taşma var');
    }

    logResult('390px mobil görünüm yatay taşma', true, '');
  } catch (err) {
    logResult('390px mobil görünüm yatay taşma', false, err.message);
  }

  // 10. Konsol hatası kontrolü
  try {
    if (consoleErrors.length > 0) {
      logResult('Konsol hatası kontrolü', false, `Konsol hataları bulundu: ${consoleErrors.join(' | ')}`);
    } else {
      logResult('Konsol hatası kontrolü', true, '');
    }
  } catch (err) {
    logResult('Konsol hatası kontrolü', false, err.message);
  }

  await browser.close();
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
