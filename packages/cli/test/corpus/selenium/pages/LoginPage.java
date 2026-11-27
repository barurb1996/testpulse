package shop.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.support.ui.WebDriverWait;

// Fixture written for Testpulse. Marker comments: `// expect: <rule>` = a finding is expected on the next line,
// `// ok` = nothing may be reported on the next line.
public class LoginPage {
  private final WebDriver driver;
  private final WebDriverWait wait;

  public LoginPage(WebDriver driver, WebDriverWait wait) { this.driver = driver; this.wait = wait; }

  public void open() { driver.get("https://example.test/login"); }

  public void submit(String user, String pass) {
    driver.findElement(By.id("user")).sendKeys(user);
    driver.findElement(By.id("pass")).sendKeys(pass);
    driver.findElement(By.id("go")).click();
  }

  /** Asserts directly. */
  public void verifyWelcome() { org.testng.Assert.assertEquals(driver.findElement(By.id("hello")).getText(), "Welcome"); }

  /** Named like a check but only reads: must not count as an assertion. */
  public void verifyBanner() { driver.findElement(By.id("banner")).getText(); }

  /** Asserts through another page method. */
  public void verifyLoggedIn() { checkHeader(); }
  void checkHeader() { org.testng.Assert.assertTrue(driver.findElement(By.id("hdr")).isDisplayed()); }

  public void slowRefresh() throws Exception {
    driver.navigate().refresh();
    // expect: selenium-thread-sleep
    Thread.sleep(3000);
  }

  public void tolerant() {
    try { driver.findElement(By.id("popup")).click(); }
    // expect: selenium-empty-catch
    catch (Exception e) { }
    try { driver.findElement(By.id("cookie")).click(); } catch (Exception e) { /* the banner is optional */ }
  }
}
