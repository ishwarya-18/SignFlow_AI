import requests
import sys
import json
from datetime import datetime

class SignFlowAPITester:
    def __init__(self, base_url="https://signspeak-57.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name} - PASSED")
        else:
            print(f"❌ {name} - FAILED: {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        if headers is None:
            headers = {'Content-Type': 'application/json'}

        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=30)
            else:
                raise ValueError(f"Unsupported method: {method}")

            success = response.status_code == expected_status
            
            if success:
                print(f"   Status: {response.status_code} ✅")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                except:
                    print(f"   Response: {response.text[:200]}...")
            else:
                error_msg = f"Expected {expected_status}, got {response.status_code}"
                print(f"   Status: {response.status_code} ❌")
                try:
                    error_data = response.json()
                    error_msg += f" - {error_data}"
                except:
                    error_msg += f" - {response.text[:200]}"
                print(f"   Error: {error_msg}")

            self.log_test(name, success, error_msg if not success else "")
            return success, response.json() if success and response.text else {}

        except requests.exceptions.Timeout:
            error_msg = "Request timeout (30s)"
            print(f"   ❌ {error_msg}")
            self.log_test(name, False, error_msg)
            return False, {}
        except requests.exceptions.ConnectionError:
            error_msg = "Connection error - server may be down"
            print(f"   ❌ {error_msg}")
            self.log_test(name, False, error_msg)
            return False, {}
        except Exception as e:
            error_msg = f"Unexpected error: {str(e)}"
            print(f"   ❌ {error_msg}")
            self.log_test(name, False, error_msg)
            return False, {}

    def test_root_endpoint(self):
        """Test the root API endpoint"""
        return self.run_test(
            "Root Endpoint",
            "GET",
            "",
            200
        )

    def test_status_create(self):
        """Test creating a status check"""
        return self.run_test(
            "Create Status Check",
            "POST",
            "status",
            200,
            data={"client_name": "test_client"}
        )

    def test_status_get(self):
        """Test getting status checks"""
        return self.run_test(
            "Get Status Checks",
            "GET",
            "status",
            200
        )

    def test_translation(self):
        """Test translation endpoint"""
        return self.run_test(
            "Translation API",
            "POST",
            "translate",
            200,
            data={
                "text": "Hello world",
                "target_language": "Spanish"
            }
        )

    def test_translation_with_asl_text(self):
        """Test translation with ASL-like text"""
        return self.run_test(
            "Translation with ASL Text",
            "POST",
            "translate",
            200,
            data={
                "text": "ABC",
                "target_language": "French"
            }
        )

    def test_history_endpoint(self):
        """Test history retrieval"""
        return self.run_test(
            "History Endpoint",
            "GET",
            "history",
            200
        )

    def test_invalid_translation(self):
        """Test translation with invalid data"""
        success, _ = self.run_test(
            "Invalid Translation Request",
            "POST",
            "translate",
            422,  # Expecting validation error
            data={
                "text": "",  # Empty text
                "target_language": ""  # Empty language
            }
        )
        return success

def main():
    print("🚀 Starting SignFlow AI Backend API Tests")
    print("=" * 50)
    
    tester = SignFlowAPITester()
    
    # Test sequence
    print("\n📡 Testing Basic Connectivity...")
    tester.test_root_endpoint()
    
    print("\n🔧 Testing Status Endpoints...")
    tester.test_status_create()
    tester.test_status_get()
    
    print("\n🌐 Testing Translation Features...")
    tester.test_translation()
    tester.test_translation_with_asl_text()
    
    print("\n📚 Testing History...")
    tester.test_history_endpoint()
    
    print("\n🚫 Testing Error Handling...")
    tester.test_invalid_translation()
    
    # Print final results
    print("\n" + "=" * 50)
    print("📊 TEST SUMMARY")
    print("=" * 50)
    print(f"Tests Run: {tester.tests_run}")
    print(f"Tests Passed: {tester.tests_passed}")
    print(f"Tests Failed: {tester.tests_run - tester.tests_passed}")
    print(f"Success Rate: {(tester.tests_passed/tester.tests_run)*100:.1f}%")
    
    if tester.tests_passed < tester.tests_run:
        print("\n❌ FAILED TESTS:")
        for result in tester.test_results:
            if not result["success"]:
                print(f"   • {result['test']}: {result['details']}")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())