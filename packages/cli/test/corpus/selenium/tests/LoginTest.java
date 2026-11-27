package shop.tests;

import org.testng.annotations.Test;
import org.openqa.selenium.WebDriver;
import shop.pages.LoginPage;

public class LoginTest {
  WebDriver driver;
  LoginPage loginPage;

  // ok
  @Test
  public void directAssertion() { loginPage.open(); org.testng.Assert.assertEquals(driver.getTitle(), "Shop"); }

  // ok
  @Test
  public void pageObjectAsserts() { loginPage.open(); loginPage.submit("a", "b"); loginPage.verifyWelcome(); }

  // ok
  @Test
  public void pageObjectAssertsTransitively() { loginPage.verifyLoggedIn(); }

  // ok
  @Test
  public void failOnTimeoutWait() { loginPage.open(); new org.openqa.selenium.support.ui.WebDriverWait(driver, java.time.Duration.ofSeconds(5)).until(d -> d.getTitle().contains("Shop")); }

  // ok
  @Test(expectedExceptions = IllegalStateException.class)
  public void expectsException() { loginPage.open(); }

  // ok
  @Test
  public void shouldNotThrowOnEmptyForm() { loginPage.submit("", ""); }

  // ok
  @Test(enabled = false)
  public void disabledWip() { loginPage.open(); }

  // expect: selenium-no-assertion
  @Test
  public void clicksAndNeverChecks() { loginPage.open(); loginPage.submit("a", "b"); }

  // expect: selenium-no-assertion
  @Test
  public void verifyNamedButOnlyReads() { loginPage.open(); loginPage.verifyBanner(); }

  // expect: selenium-no-assertion
  @Test
  public void printsInsteadOfChecking() { System.out.println(driver.getTitle()); }

  @Test
  public void tautology() {
    // expect: selenium-tautological-assertion
    org.testng.Assert.assertTrue(true);
  }
}
